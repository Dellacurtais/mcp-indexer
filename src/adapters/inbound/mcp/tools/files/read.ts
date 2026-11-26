import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  extractSymbolBodyFromContent,
  findEnclosingDeclLine,
  findSymbolDeclLineFromContent,
  readFileSlice,
} from '../../../../outbound/filesystem/code-reader.js';
import { defineTool } from '../../tool.js';
import { normalizeFilePath, withProject } from '../utils/project-tool.js';
import { AUTO_FULL_BYTE_THRESHOLD, AUTO_FULL_THRESHOLD, FILE_READ_BUDGET } from './constants/read.js';

export const read_file = defineTool({
  name: 'read_file',
  description:
    'Read a file slice with smart defaults. Auto-returns the whole file when it has ≤800 lines (no pagination needed for most source files).\n' +
    '\n' +
    'Decision tree (follow this BEFORE calling read_file):\n' +
    "1. Don't know total_lines? → call get_file_skeleton FIRST. It returns file size + outline in <100 tokens.\n" +
    '2. File ≤800 lines → read_file returns the whole file in one call (auto-full).\n' +
    '3. File >800 + you know the symbol name → pass `symbol: "<name>"` (or call get_symbol_body).\n' +
    '4. File >800 + you have a stack frame / grep hit → pass `around_line: <n>` to get the enclosing function.\n' +
    '5. File >800 + you know a string → pass `search_term:` to center the window on the first match.\n' +
    '6. File >800 + you need everything → pass `force: true` (returns the full file in one call).\n' +
    '\n' +
    'NEVER: paginate more than twice on the same file. After 2 calls without finding what you need, switch tactics (skeleton, symbol, grep, force). The doom-loop guard aborts repetitive turns.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      symbol: {
        type: 'string',
        description:
          'Return only the body of this symbol (function/class/etc.). Wins over start_line/end_line/search_term when set.',
      },
      around_line: {
        type: 'number',
        description:
          'Return the symbol body that contains this 1-indexed line. Useful when you have a stack frame or grep hit.',
      },
      search_term: {
        type: 'string',
        description: 'Center the read window around the first match of this regex (case-insensitive).',
      },
      start_line: { type: 'number' },
      end_line: { type: 'number' },
      max_lines: { type: 'number', description: 'Default 400.' },
      force: {
        type: 'boolean',
        description: 'Return the full file in one call. Use for files >800 lines when you need everything.',
      },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result marker. Set true ONLY when you believe the file changed since a previous read. Orthogonal to `force` — `force` controls truncation (size), `force_reread` controls cache (skip the dup-content marker). Default false.',
      },
    },
    required: ['project_name', 'file_path'],
  },
  handler: withProject((args, { db }, project) => {
    const filePath = normalizeFilePath(args.file_path as string, project.root_path);
    const file = db.getFile(project.id, filePath);
    const abs = join(project.root_path, filePath);

    // Auto-full also requires the file to be small in BYTES — a short-in-lines
    // but huge-in-bytes file (minified/generated, long lines) would otherwise
    // claim "full file" and then get trimmed by the read budget. Kept under the
    // 22KB read budget so an auto-full is always returned whole.

    // Symbol-targeted modes (shared by both DB-indexed and disk-fallback paths).
    // Loads full content once and extracts only the requested symbol body.
    const symbolArg = typeof args.symbol === 'string' ? (args.symbol as string).trim() : '';
    const aroundLine = typeof args.around_line === 'number' ? (args.around_line as number) : null;
    if (symbolArg || aroundLine !== null) {
      let content: string;
      try {
        content = readFileSync(abs, 'utf-8');
      } catch (e) {
        throw new Error(
          `File "${filePath}" not found on disk: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      const totalLines = content.split('\n').length;
      let anchor: number | null = null;
      if (symbolArg) {
        anchor = findSymbolDeclLineFromContent(content, symbolArg);
        if (anchor === null) {
          throw new Error(
            `Symbol '${symbolArg}' not found in ${filePath}. Fall back to a line range, search_term, or grep first.`,
          );
        }
      } else if (aroundLine !== null) {
        anchor = findEnclosingDeclLine(content, aroundLine);
      }
      if (anchor !== null) {
        const body = extractSymbolBodyFromContent(filePath, content, anchor);
        const header = `${filePath} — symbol body (lines ${body.start_line}-${body.end_line} of ${totalLines})\n`;
        return header + body.body;
      }
    }

    // Disk fallback: file exists on disk but isn't in the index. Read it
    // directly so the agent gets the content in non-indexed projects and
    // for files created in this session. Surface a tag so the model knows
    // it's seeing fallback output.
    if (!file) {
      let stat: { isFile(): boolean; size: number };
      try {
        stat = statSync(abs);
      } catch {
        throw new Error(
          `File "${filePath}" not found in index nor on disk. Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
        );
      }
      if (!stat.isFile()) {
        throw new Error(`Path "${filePath}" exists but is a directory. Use list_directory on it instead.`);
      }
      const startLineArg = args.start_line as number | undefined;
      const endLineArg = args.end_line as number | undefined;
      let startLine = startLineArg ?? 1;
      const maxLines = (args.max_lines as number | undefined) ?? 400;
      const autoFull = process.env.CODER_READ_FILE_AUTOFULL_DISABLE !== '1';
      try {
        const content = readFileSync(abs, 'utf-8');
        const lines = content.split('\n');
        const total = lines.length;
        const force = args.force === true;
        const isAutoFull =
          autoFull &&
          !args.search_term &&
          startLineArg === undefined &&
          endLineArg === undefined &&
          total <= AUTO_FULL_THRESHOLD &&
          content.length <= AUTO_FULL_BYTE_THRESHOLD;

        let headerNote = '';
        if (typeof args.search_term === 'string' && args.search_term.length > 0 && !isAutoFull) {
          const term = args.search_term as string;
          try {
            const re = new RegExp(term, 'i');
            const idx = lines.findIndex((l) => re.test(l));
            if (idx === -1)
              return `[Search term "${term}" not found in ${filePath}. Use grep_code to search across files.]`;
            startLine = Math.max(1, idx + 1 - Math.floor(maxLines / 2));
            headerNote = `[Auto-scrolled to line ${idx + 1} matching "${term}"]\n`;
          } catch (e) {
            return `Invalid search_term regex: ${(e as Error).message}`;
          }
        }

        const endLine =
          endLineArg ?? (force || isAutoFull ? total : Math.min(total, startLine + maxLines - 1));
        const slice = lines.slice(startLine - 1, endLine);
        const numbered = slice.map((l, i) => `${startLine + i}\t${l}`).join('\n');
        const ext = filePath.split('.').pop() ?? '';
        const tag = isAutoFull
          ? ' [auto-full: file ≤800 lines]'
          : endLine < total && total > AUTO_FULL_THRESHOLD
            ? ' [auto-full off — file > 800 lines, pass force=true to read all]'
            : '';
        const header = `${filePath} | ${total} lines | ${ext} | [disk fallback — file not indexed]\n[lines ${startLine}-${endLine}]${tag}\n`;
        const remaining = total - endLine;
        const footer =
          remaining > 0
            ? `\n... [${remaining} more lines — pass force=true, symbol, around_line, or search_term]`
            : '';
        return header + headerNote + numbered + footer;
      } catch (e) {
        throw new Error(
          `Failed to read ${filePath} from disk: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    const startLine = args.start_line as number | undefined;
    const endLine = args.end_line as number | undefined;
    const maxLines = (args.max_lines as number) ?? 400;
    const force = args.force === true;
    const autoFull = process.env.CODER_READ_FILE_AUTOFULL_DISABLE !== '1';
    let start = startLine ?? 1;
    let headerNote = '';

    // Auto-full: when the file fits in AUTO_FULL_THRESHOLD lines AND the
    // caller didn't explicitly opt out via env, return the whole thing in a
    // single response. This is the single biggest lever against pagination
    // loops — most source files are <800 lines.
    const isAutoFull =
      autoFull &&
      !args.search_term &&
      startLine === undefined &&
      endLine === undefined &&
      file.line_count <= AUTO_FULL_THRESHOLD &&
      (file.size ?? 0) <= AUTO_FULL_BYTE_THRESHOLD;

    if (typeof args.search_term === 'string' && args.search_term.length > 0 && !isAutoFull) {
      const term = args.search_term as string;
      try {
        const content = readFileSync(abs, 'utf-8');
        const lines = content.split('\n');
        const re = new RegExp(term, 'i');
        const idx = lines.findIndex((l) => re.test(l));
        if (idx === -1) {
          return `[Search term "${term}" not found in ${filePath}. Use grep_code to search across files.]`;
        }
        start = Math.max(1, idx + 1 - Math.floor(maxLines / 2));
        headerNote = `[Auto-scrolled to line ${idx + 1} matching "${term}"]\n`;
      } catch (e) {
        return `Failed to read file for search_term: ${(e as Error).message}`;
      }
    }

    const defaultEnd =
      force || isAutoFull ? file.line_count : Math.min(file.line_count, start + maxLines - 1);
    const end = endLine ?? defaultEnd;
    try {
      const slice = readFileSlice(abs, start, end);
      const ext = filePath.split('.').pop() ?? '';
      // Enforce a char budget HERE so the header always reports the range we
      // actually return. Otherwise force=true builds a [lines 1-867] header and
      // the generic output cap byte-slices the body, leaving the header lying.

      let kept = slice.lines;
      let effEnd = end;
      let budgetTrimmed = false;
      let acc = 0;
      for (let i = 0; i < slice.lines.length; i++) {
        const rendered = `${start + i}\t${slice.lines[i]}\n`.length;
        if (acc + rendered > FILE_READ_BUDGET && i > 0) {
          kept = slice.lines.slice(0, i);
          effEnd = start + i - 1;
          budgetTrimmed = true;
          break;
        }
        acc += rendered;
      }
      const numbered = kept.map((l, i) => `${start + i}\t${l}`).join('\n');
      const remaining = file.line_count - effEnd;
      const tag =
        isAutoFull && !budgetTrimmed
          ? ' [auto-full: file ≤800 lines]'
          : remaining > 0 && file.line_count > AUTO_FULL_THRESHOLD
            ? ' [auto-full off — file > 800 lines, pass force=true to read all]'
            : '';
      const richHeader = `${filePath} | ${file.line_count} lines | ${ext}${file.layer ? ` | layer=${file.layer}` : ''}\n[lines ${start}-${effEnd}]${tag}\n`;
      const footer =
        remaining > 0
          ? budgetTrimmed
            ? `\n... [${remaining} more lines — output capped; pass start_line=${effEnd + 1} to continue]`
            : `\n... [${remaining} more lines — pass force=true, symbol, around_line, or search_term]`
          : '';
      return richHeader + headerNote + numbered + footer;
    } catch (e) {
      return `Failed: ${(e as Error).message}`;
    }
  }),
});
