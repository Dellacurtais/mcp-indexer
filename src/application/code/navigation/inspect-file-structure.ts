import type { FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project } from '../../../domain/code/interfaces/index.js';
import type {
  InspectFileStructureActions,
  DescribeFileOptions,
  FileSkeletonOptions,
} from '../../ports/interfaces/inspect-file-structure.js';
import type { CodeSource } from '../../ports/interfaces/code-source.js';
import {
  inferFileRole,
  joinCapped,
  renderSymbolTree,
  type OutlineSymbol,
} from '../../../domain/code/utils/symbol-outline.js';
import { normalizeFilePath } from '../../../domain/code/utils/normalize-file-path.js';
export class InspectFileStructure implements InspectFileStructureActions {
  constructor(
    private readonly catalog: FileCatalog,
    private readonly files: CodeSource,
  ) {}
  async describe(project: Project, input: DescribeFileOptions) {
    const filePath = normalizeFilePath(input.filePath, project.root_path);
    const file = this.catalog.getFile(project.id, filePath);
    if (!file) {
      // Tree-sitter fallback (same logic as get_file_skeleton). Skips
      // dependency / dependents data since those are DB-only — the agent
      // gets a structural outline instead of a full file_structure record.
      const fallback = await this.files.diskSkeletonFallback(project.root_path, filePath);
      if (!fallback) {
        throw new Error(
          `File "${filePath}" not found in index nor on disk (or its language is unsupported). ` +
            `Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
        );
      }
      const maxSymbolsX = input.maxSymbols ?? 50;
      const shownX = fallback.symbols.slice(0, maxSymbolsX);
      const sectionsX: string[] = [
        `# ${filePath}`,
        `Lines: ${fallback.lineCount} | Source: tree-sitter fallback (project not indexed)`,
        '',
        `## Symbols (${fallback.symbols.length})`,
      ];
      if (fallback.symbols.length > maxSymbolsX) {
        sectionsX.push(
          `[truncated: showing ${shownX.length}/${fallback.symbols.length} symbols — pass max_symbols to broaden, or use get_file_skeleton.]`,
        );
      }
      for (const s of shownX) {
        const parts = [`### ${s.kind} \`${s.name}\``];
        if (s.signature) parts.push(`Signature: \`${s.signature}\``);
        if (s.parent) parts.push(`Parent: ${s.parent}`);
        if (s.line) parts.push(`Line: ${s.line}`);
        sectionsX.push(parts.join('\n'));
      }
      return sectionsX.join('\n');
    }
    const symbols = this.catalog.getSymbolsByFile(project.id, filePath);
    const concepts = JSON.parse(file.concepts) as string[];
    const deps = this.catalog.getDependencies(file.id, project.id);
    const dependents = this.catalog.getDependents(project.id, file.id);

    const role = inferFileRole(file.path);
    const metaBits = [
      file.complexity && file.complexity !== 'unknown' ? `complexity=${file.complexity}` : '',
      file.layer && file.layer !== 'unknown' ? `layer=${file.layer}` : '',
      file.is_entry_point ? 'entry-point' : '',
      file.is_test ? 'test' : '',
    ].filter(Boolean);
    const sections = [
      `# ${file.path} · ${file.line_count} lines · ${file.language}`,
      role ? `Role: ${role}` : '',
      metaBits.length ? metaBits.join(' | ') : '',
    ].filter(Boolean);
    // Drop the empty Summary/Concepts blocks (no LLM enrichment in this build).
    if (file.summary) sections.push('', '## Summary', file.summary);
    if (concepts.length) sections.push('', `Concepts: ${concepts.join(', ')}`);

    if (deps.length > 0) {
      sections.push(
        '',
        '## Dependencies (imports)',
        deps
          .map(
            (d) =>
              `- [${d.dep_type}] ${d.import_path}${d.target_file_path ? ` → ${d.target_file_path}` : ''}`,
          )
          .join('\n'),
      );
    }
    if (dependents.length > 0) {
      sections.push(
        '',
        '## Dependents (imported by)',
        dependents.map((d) => `- ${d.source_file_path} (via ${d.import_path})`).join('\n'),
      );
    }

    if (symbols.length > 0) {
      const maxSymbols = input.maxSymbols ?? 50;
      const shownSymbols = symbols.slice(0, maxSymbols);

      sections.push('', `## Symbols (${symbols.length})`);
      if (symbols.length > maxSymbols) {
        sections.push(
          `[truncated: showing ${maxSymbols}/${symbols.length} symbols — file has too many symbols. Use get_file_skeleton or grep_code for deeper exploration without context bloat.]`,
        );
      }

      for (const s of shownSymbols) {
        const parts = [`### ${s.kind} \`${s.name}\``];
        if (s.signature) parts.push(`Signature: \`${s.signature}\``);
        if (s.comment) parts.push(s.comment);
        if (s.parent) parts.push(`Parent: ${s.parent}`);
        if (s.line) parts.push(`Line: ${s.line}`);
        const tags = JSON.parse(s.tags) as string[];
        if (tags.length > 0) parts.push(`Tags: ${tags.join(', ')}`);
        sections.push(parts.join('\n'));
      }
    }
    return sections.join('\n');
  }

  async skeleton(project: Project, input: FileSkeletonOptions) {
    const filePath = normalizeFilePath(input.filePath, project.root_path);
    const kindFilter = input.kind;
    const nameFilter = input.filter;
    const maxSymbols = input.maxSymbols ?? 100;
    const applyFilters = <T extends { kind: string; name: string }>(syms: T[]): T[] => {
      let out = syms;
      if (kindFilter) out = out.filter((s) => s.kind === kindFilter);
      if (nameFilter) {
        try {
          const re = new RegExp(nameFilter);
          out = out.filter((s) => re.test(s.name));
        } catch {
          /* ignore */
        }
      }
      return out;
    };

    const file = this.catalog.getFile(project.id, filePath);
    if (!file) {
      // Tree-sitter fallback: parse off disk so the agent gets a digest even
      // when the project isn't indexed yet.
      const fallback = await this.files.diskSkeletonFallback(project.root_path, filePath);
      if (!fallback) {
        throw new Error(
          `File "${filePath}" not found in index nor on disk (or its language is unsupported). ` +
            `Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
        );
      }
      const syms = applyFilters(fallback.symbols);
      const ext = filePath.split('.').pop() ?? '';
      const lines = [`# ${filePath} · ${fallback.lineCount} lines · ${ext}  (not indexed — tree-sitter)`];
      const role = inferFileRole(filePath);
      if (role) lines.push(`Role: ${role}`);
      lines.push('', '## Symbols');
      if (syms.length > maxSymbols)
        lines.push(`(showing ${maxSymbols}/${syms.length} — refine with kind/filter/max_symbols)`);
      lines.push(renderSymbolTree(syms as OutlineSymbol[], maxSymbols) || '(no symbols)');
      return lines.join('\n');
    }

    const symbols = applyFilters(this.catalog.getSymbolsByFile(project.id, filePath));

    // Regex fallback for files the structural pass under-extracted.
    const extras: OutlineSymbol[] = [];
    if (symbols.length < 3 && file.line_count > 80 && !kindFilter && !nameFilter) {
      try {
        const known = new Set(symbols.map((s) => `${s.line}:${s.name}`));
        for (const e of this.files.skeleton(project.root_path, filePath)) {
          if (known.has(`${e.line}:${e.name}`)) continue;
          extras.push({ line: e.line, kind: e.kind, name: e.name });
        }
      } catch {
        /* ignore */
      }
    }

    const all: OutlineSymbol[] = [
      ...symbols.map((s) => ({ name: s.name, kind: s.kind, line: s.line, parent: s.parent })),
      ...extras,
    ];

    const lines = [`# ${filePath} · ${file.line_count} lines · ${file.language}`];
    const role = inferFileRole(filePath);
    if (role) lines.push(`Role: ${role}`);
    if (file.summary) lines.push(`Summary: ${file.summary}`); // populated by `code-context enrich`

    const imports = joinCapped(this.catalog.getDependencies(file.id, project.id).map((d) => d.import_path));
    const exports = joinCapped(symbols.filter((s) => s.exported && !s.parent).map((s) => s.name));
    if (imports || exports) {
      lines.push('');
      if (imports) lines.push(`Imports: ${imports}`);
      if (exports) lines.push(`Exports: ${exports}`);
    }

    lines.push('', '## Symbols');
    if (all.length > maxSymbols)
      lines.push(`(showing ${maxSymbols}/${all.length} — refine with kind/filter/max_symbols)`);
    lines.push(renderSymbolTree(all, maxSymbols) || '(no symbols)');
    return lines.join('\n');
  }
}
