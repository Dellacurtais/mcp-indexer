import { MAX_CALLERS_PER_NODE } from './constants/references.js';
import { grepInFiles } from '../../../../outbound/filesystem/code-reader.js';
import { defineTool } from '../../tool.js';
import { scanDiskForGrep } from '../search.js';
import { withProject } from '../utils/project-tool.js';
import { findCallersOnDisk, findSymbolOnDisk } from '../utils/symbol-disk.js';

export const find_references = defineTool({
  name: 'find_references',
  description:
    'Find all files that reference a symbol. When the symbol name is ambiguous, the response includes a list of candidate definitions; pass file_path to scope references to a specific definition.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: {
        type: 'string',
        description: 'Optional, for disambiguation when symbol_name is defined in multiple files',
      },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
  handler: withProject(async (args, { db }, project) => {
    const symbolName = args.symbol_name as string;
    const filePath = args.file_path as string | undefined;
    const asJson = args.format === 'json';

    const candidates = db.findSymbolsByName(project.id, symbolName);
    const ambiguous = candidates.length > 1 && !filePath;

    const refs = db.getSymbolCallers(project.id, symbolName);
    if (refs.length > 0) {
      if (asJson) {
        return JSON.stringify({
          symbol_name: symbolName,
          source: 'db',
          ambiguous,
          candidates: ambiguous
            ? candidates.slice(0, 10).map((c) => ({
                file_path: c.file_path,
                line: c.line,
                kind: c.kind,
              }))
            : undefined,
          total: refs.length,
          references: refs.map((r) => ({
            file_path: r.referencing_file_path,
            line: r.line,
            context: r.context,
          })),
        });
      }
      const defBlock: string[] = [];
      if (ambiguous) {
        defBlock.push(`[note] '${symbolName}' is defined in ${candidates.length} files:`);
        for (const c of candidates.slice(0, 10)) {
          defBlock.push(`  - ${c.file_path}:${c.line ?? '?'} [${c.kind}]`);
        }
        defBlock.push('Pass file_path to scope references to a specific definition.');
        defBlock.push('');
      }
      return (
        defBlock.join('\n') +
        refs
          .map((r) => `${r.referencing_file_path}:${r.line ?? '?'}${r.context ? `: ${r.context}` : ''}`)
          .join('\n')
      );
    }
    // Fallback: grep the project files directly. Prefer the indexed file
    // list; when empty (project never indexed), scan the disk so the agent
    // still gets useful results instead of an empty response.
    const allFiles = db.listFiles(project.id).map((f) => f.path);
    const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`\\b${escaped}\\b`);
    let hits = grepInFiles(project.root_path, allFiles, pattern, 50);
    let usedDisk = false;
    if (hits.length === 0) {
      const diskFiles = await scanDiskForGrep(
        project.root_path,
        '**/*.{ts,tsx,js,jsx,mjs,cjs,py,go,rs,java,cs,kt,swift,rb,php,c,h,cpp,hpp}',
      );
      hits = grepInFiles(project.root_path, diskFiles, pattern, 50);
      usedDisk = hits.length > 0;
    }
    if (asJson) {
      return JSON.stringify({
        symbol_name: symbolName,
        source: usedDisk ? 'disk_grep_fallback' : 'grep_fallback',
        ambiguous,
        total: hits.length,
        references: hits.map((h) => ({ file_path: h.file, line: h.line, context: h.text })),
      });
    }
    if (hits.length === 0) return 'No references found.';
    const tag = usedDisk
      ? '[disk-grep fallback — project not indexed; results from on-disk scan]'
      : '[grep fallback — symbol_references DB empty]';
    return `${tag}\n` + hits.map((h) => `${h.file}:${h.line}: ${h.text}`).join('\n');
  }),
});

export const trace_usage = defineTool({
  name: 'trace_usage',
  description: 'Trace the full usage tree of a symbol (who calls it, and who calls those callers)',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      depth: { type: 'number', description: 'Max depth (default 3)' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
  handler: withProject(async (args, { db }, project) => {
    const depth = (args.depth as number) ?? 3;
    const symbolName = args.symbol_name as string;
    const tree = db.traceSymbolUsage(project.id, symbolName, depth);

    // Disk fallback: when the index has no record of the symbol, walk the
    // project tree and report direct callers via grep. Depth>1 isn't viable
    // without a caller graph, so we cap at 1 and tell the agent why.
    if (!tree.defined_in && tree.callers.length === 0) {
      const located = await findSymbolOnDisk(project.root_path, symbolName);
      const callers = await findCallersOnDisk(
        project.root_path,
        symbolName,
        located?.file ?? null,
        located?.line ?? null,
        20,
      );
      const lines: string[] = [
        `# Usage Tree: \`${symbolName}\``,
        located
          ? `Defined in: ${located.file}:${located.line} [tree-sitter fallback]`
          : 'Definition not found in index nor on disk',
        '',
      ];
      if (callers.length === 0) {
        lines.push('No usages found.');
      } else {
        lines.push(`## Callers (depth: 1, disk-grep fallback — project not indexed)`);
        for (const c of callers) {
          lines.push(`- **${c.file}**:${c.line}: ${c.text}`);
        }
        if (depth > 1) {
          lines.push('');
          lines.push(
            `[note] requested depth=${depth} but disk fallback only supports depth=1 — re-index the project for full caller-graph traversal.`,
          );
        }
      }
      return lines.join('\n');
    }

    const formatTree = (callers: typeof tree.callers, indent: string): string => {
      const shownCallers = callers.slice(0, MAX_CALLERS_PER_NODE);
      const isTruncated = callers.length > MAX_CALLERS_PER_NODE;

      const result = shownCallers
        .map((c) => {
          const lines = [`${indent}- **${c.file}**${c.line ? `:${c.line}` : ''}`];
          if (c.symbols_in_file.length > 0) {
            lines.push(`${indent}  Symbols here: ${c.symbols_in_file.map((s) => `\`${s}\``).join(', ')}`);
          }
          if (c.callers.length > 0) {
            lines.push(`${indent}  Called by:`);
            lines.push(formatTree(c.callers as typeof tree.callers, indent + '    '));
          }
          return lines.join('\n');
        })
        .join('\n');

      if (isTruncated) {
        return (
          result +
          `\n${indent}- [... and ${callers.length - MAX_CALLERS_PER_NODE} more callers omitted here to protect context limits. Use find_references on specific parents to drill down.]`
        );
      }
      return result;
    };

    const sections = [
      `# Usage Tree: \`${tree.symbol}\``,
      tree.defined_in ? `Defined in: ${tree.defined_in}` : 'Definition not found in index',
      '',
    ];
    if (tree.callers.length === 0) {
      sections.push('No usages found.');
    } else {
      sections.push(`## Callers (depth: ${depth})`);
      sections.push(formatTree(tree.callers, ''));
    }
    return sections.join('\n');
  }),
});
