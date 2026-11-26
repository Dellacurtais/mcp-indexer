import type { SymbolCatalog, FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type {
  FindReferencesActions,
  FindReferencesOptions,
  TraceUsageOptions,
} from '../../ports/interfaces/find-references.js';
import type { CodeSource } from '../../ports/interfaces/code-source.js';
import { MAX_CALLERS_PER_NODE } from '../constants/references.js';
export class FindReferences implements FindReferencesActions {
  constructor(
    private readonly catalog: SymbolCatalog & FileCatalog,
    private readonly files: CodeSource,
  ) {}
  async find(project: Project, input: FindReferencesOptions) {
    const symbolName = input.symbolName;
    const filePath = input.filePath;
    const asJson = input.format === 'json';

    const candidates = this.catalog.findSymbolsByName(project.id, symbolName);
    const ambiguous = candidates.length > 1 && !filePath;

    const refs = this.catalog.getSymbolCallers(project.id, symbolName);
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
    const allFiles = this.catalog.listFiles(project.id).map((f) => f.path);
    const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`\\b${escaped}\\b`);
    let hits = this.files.grepInFiles(project.root_path, allFiles, pattern, 50);
    let usedDisk = false;
    if (hits.length === 0) {
      const diskFiles = await this.files.scanDiskForGrep(
        project.root_path,
        '**/*.{ts,tsx,js,jsx,mjs,cjs,py,go,rs,java,cs,kt,swift,rb,php,c,h,cpp,hpp}',
      );
      hits = this.files.grepInFiles(project.root_path, diskFiles, pattern, 50);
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
  }

  async trace(project: Project, input: TraceUsageOptions) {
    const depth = input.depth ?? 3;
    const symbolName = input.symbolName;
    const tree = this.catalog.traceSymbolUsage(project.id, symbolName, depth);

    // Disk fallback: when the index has no record of the symbol, walk the
    // project tree and report direct callers via grep. Depth>1 isn't viable
    // without a caller graph, so we cap at 1 and tell the agent why.
    if (!tree.defined_in && tree.callers.length === 0) {
      const located = await this.files.findSymbolOnDisk(project.root_path, symbolName);
      const callers = await this.files.findCallersOnDisk(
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
  }
}
