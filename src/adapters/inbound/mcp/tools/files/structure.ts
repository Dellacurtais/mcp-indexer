import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { treeSitterSymbols } from '../../../../outbound/code-index/incremental.js';
import { extractSkeletonFromFile } from '../../../../outbound/filesystem/code-reader.js';
import { defineTool } from '../../tool.js';
import { inferFileRole, joinCapped, renderSymbolTree, type OutlineSymbol } from '../_render.js';
import { normalizeFilePath, withProject } from '../utils/project-tool.js';

/**
 * Tree-sitter-driven skeleton fallback. Used when the symbol DB has no row
 * for the file (project never indexed, or freshly created file). Reads
 * directly from disk under the project root and returns a skeleton-shaped
 * payload that callers can render in either text or JSON form.
 *
 * Returns null when the file isn't on disk or tree-sitter can't parse it.
 */
export async function diskSkeletonFallback(
  projectRoot: string,
  relPath: string,
): Promise<{
  symbols: Array<{
    line: number;
    end_line?: number;
    kind: string;
    name: string;
    signature: string;
    parent: string | null;
  }>;
  lineCount: number;
  bytes: number;
} | null> {
  const abs = join(projectRoot, relPath);
  if (!existsSync(abs)) return null;
  let content: string;
  try {
    content = readFileSync(abs, 'utf-8');
  } catch {
    return null;
  }
  let stat: { size: number };
  try {
    stat = statSync(abs);
  } catch {
    stat = { size: content.length };
  }
  const lineCount = content.split('\n').length;
  const ts = await treeSitterSymbols(relPath, content);
  if (ts) {
    return {
      symbols: ts.symbols.map((s) => ({
        line: s.line,
        end_line: s.end_line,
        kind: s.kind,
        name: s.name,
        signature: s.signature,
        parent: s.parent,
      })),
      lineCount,
      bytes: stat.size,
    };
  }
  // Last-resort regex skeleton — covers languages without a tree-sitter grammar.
  const regex = extractSkeletonFromFile(abs);
  if (regex.length === 0) return null;
  return {
    symbols: regex.map((e) => ({
      line: e.line,
      end_line: undefined,
      kind: e.kind,
      name: e.name,
      signature: e.signature,
      parent: null,
    })),
    lineCount,
    bytes: stat.size,
  };
}

export const get_file_structure = defineTool({
  name: 'get_file_structure',
  description:
    'Get file details and symbols. Hard-capped to max_symbols (default 50) to protect context limits. Use get_file_skeleton if you just need a broad outline.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      max_symbols: { type: 'number', description: 'Max symbols to list. Default 50.' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result marker. Set true if you believe the file changed since a previous call. Default false.',
      },
    },
    required: ['project_name', 'file_path'],
  },
  handler: withProject(async (args, { db }, project) => {
    const filePath = normalizeFilePath(args.file_path as string, project.root_path);
    const file = db.getFile(project.id, filePath);
    if (!file) {
      // Tree-sitter fallback (same logic as get_file_skeleton). Skips
      // dependency / dependents data since those are DB-only — the agent
      // gets a structural outline instead of a full file_structure record.
      const fallback = await diskSkeletonFallback(project.root_path, filePath);
      if (!fallback) {
        throw new Error(
          `File "${filePath}" not found in index nor on disk (or its language is unsupported). ` +
            `Use list_directory or search to find the correct path. Do not retry with the same file_path.`,
        );
      }
      const maxSymbolsX = (args.max_symbols as number) ?? 50;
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
    const symbols = db.getSymbolsByFile(project.id, filePath);
    const concepts = JSON.parse(file.concepts) as string[];
    const deps = db.getDependencies(file.id, project.id);
    const dependents = db.getDependents(project.id, file.id);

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
      const maxSymbols = (args.max_symbols as number) ?? 50;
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
  }),
});

export const get_file_skeleton = defineTool({
  name: 'get_file_skeleton',
  description:
    'Markdown digest of a file: header + role + imports + exports + a nested symbol outline. Token-cheap; prefer this over reading whole files. Capped by max_symbols (default 100).',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      kind: { type: 'string', description: 'Filter by symbol kind' },
      filter: { type: 'string', description: 'Regex on symbol name' },
      max_symbols: { type: 'number', description: 'Max symbols listed (default 100)' },
    },
    required: ['project_name', 'file_path'],
  },
  handler: withProject(async (args, { db }, project) => {
    const filePath = normalizeFilePath(args.file_path as string, project.root_path);
    const kindFilter = args.kind as string | undefined;
    const nameFilter = args.filter as string | undefined;
    const maxSymbols = (args.max_symbols as number) ?? 100;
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

    const file = db.getFile(project.id, filePath);
    if (!file) {
      // Tree-sitter fallback: parse off disk so the agent gets a digest even
      // when the project isn't indexed yet.
      const fallback = await diskSkeletonFallback(project.root_path, filePath);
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

    const symbols = applyFilters(db.getSymbolsByFile(project.id, filePath));

    // Regex fallback for files the structural pass under-extracted.
    const extras: OutlineSymbol[] = [];
    if (symbols.length < 3 && file.line_count > 80 && !kindFilter && !nameFilter) {
      try {
        const known = new Set(symbols.map((s) => `${s.line}:${s.name}`));
        for (const e of extractSkeletonFromFile(join(project.root_path, filePath))) {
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

    const imports = joinCapped(db.getDependencies(file.id, project.id).map((d) => d.import_path));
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
  }),
});
