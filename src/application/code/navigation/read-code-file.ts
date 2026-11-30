import type { FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type { ReadCodeFileActions, ReadFileOptions } from '../../ports/interfaces/read-code-file.js';
import type { CodeSource } from '../../ports/interfaces/code-source.js';
import { normalizeFilePath } from '../../../domain/code/utils/normalize-file-path.js';
import {
  extractSymbolBodyFromContent,
  findEnclosingDeclLine,
  findSymbolDeclLineFromContent,
} from '../../../domain/code/utils/source-declarations.js';
import { AUTO_FULL_BYTE_THRESHOLD, AUTO_FULL_THRESHOLD, FILE_READ_BUDGET } from '../constants/read.js';
export class ReadCodeFile implements ReadCodeFileActions {
  constructor(
    private readonly catalog: FileCatalog,
    private readonly files: CodeSource,
    private readonly autoFull: boolean,
  ) {}
  read(project: Project, input: ReadFileOptions) {
    const filePath = normalizeFilePath(input.filePath, project.root_path);
    const file = this.catalog.getFile(project.id, filePath);

    // Auto-full also requires the file to be small in BYTES — a short-in-lines
    // but huge-in-bytes file (minified/generated, long lines) would otherwise
    // claim "full file" and then get trimmed by the read budget. Kept under the
    // 22KB read budget so an auto-full is always returned whole.

    // Symbol-targeted modes (shared by both DB-indexed and disk-fallback paths).
    // Loads full content once and extracts only the requested symbol body.
    const symbolArg = typeof input.symbol === 'string' ? input.symbol.trim() : '';
    const aroundLine = typeof input.aroundLine === 'number' ? input.aroundLine : null;
    if (symbolArg || aroundLine !== null) {
      let content: string;
      try {
        content = this.files.read(project.root_path, filePath);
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
        stat = this.files.fileStat(project.root_path, filePath);
      } catch {
        throw new Error(
          `File "${filePath}" not found in index nor on disk. Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
        );
      }
      if (!stat.isFile()) {
        throw new Error(`Path "${filePath}" exists but is a directory. Use list_directory on it instead.`);
      }
      const startLineArg = input.startLine;
      const endLineArg = input.endLine;
      let startLine = startLineArg ?? 1;
      const maxLines = input.maxLines ?? 400;
      const autoFull = this.autoFull;
      try {
        const content = this.files.read(project.root_path, filePath);
        const lines = content.split('\n');
        const total = lines.length;
        const force = input.force === true;
        const isAutoFull =
          autoFull &&
          !input.searchTerm &&
          startLineArg === undefined &&
          endLineArg === undefined &&
          total <= AUTO_FULL_THRESHOLD &&
          content.length <= AUTO_FULL_BYTE_THRESHOLD;

        let headerNote = '';
        if (typeof input.searchTerm === 'string' && input.searchTerm.length > 0 && !isAutoFull) {
          const term = input.searchTerm;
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

    const startLine = input.startLine;
    const endLine = input.endLine;
    const maxLines = input.maxLines ?? 400;
    const force = input.force === true;
    const autoFull = this.autoFull;
    let start = startLine ?? 1;
    let headerNote = '';

    // Auto-full: when the file fits in AUTO_FULL_THRESHOLD lines AND the
    // caller didn't explicitly opt out via env, return the whole thing in a
    // single response. This is the single biggest lever against pagination
    // loops — most source files are <800 lines.
    const isAutoFull =
      autoFull &&
      !input.searchTerm &&
      startLine === undefined &&
      endLine === undefined &&
      file.line_count <= AUTO_FULL_THRESHOLD &&
      (file.size ?? 0) <= AUTO_FULL_BYTE_THRESHOLD;

    if (typeof input.searchTerm === 'string' && input.searchTerm.length > 0 && !isAutoFull) {
      const term = input.searchTerm;
      try {
        const content = this.files.read(project.root_path, filePath);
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
      const slice = this.files.slice(project.root_path, filePath, start, end);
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
  }
}
