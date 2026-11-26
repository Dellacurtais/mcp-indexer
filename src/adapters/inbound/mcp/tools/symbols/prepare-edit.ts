import { extractSymbolBody } from '../../../../outbound/filesystem/code-reader.js';
import { defineTool } from '../../tool.js';
import { withProject } from '../utils/project-tool.js';
import { findCallersOnDisk, findSymbolOnDisk } from '../utils/symbol-disk.js';

export const prepare_edit = defineTool({
  name: 'prepare_edit',
  description:
    'One-shot context bundle for editing a symbol: body + callers + neighbors + imports + tests. Replaces 5+ separate calls. Callers are capped by max_callers (default 10) and sorted by proximity (same file > same dir > rest). If the symbol name is ambiguous, returns candidate list — pass file_path to disambiguate.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: {
        type: 'string',
        description: 'Optional, for disambiguation when symbol_name is not unique',
      },
      max_callers: { type: 'number', description: 'Max callers listed (default 10)' },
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
    const maxCallers = (args.max_callers as number) ?? 10;
    const asJson = args.format === 'json';

    let sym = filePath ? db.findSymbolByName(project.id, symbolName, { filePath }) : undefined;
    if (!sym) {
      const candidates = db.findSymbolsByName(project.id, symbolName);
      if (candidates.length === 0) {
        // Disk fallback: locate the symbol via tree-sitter + regex on disk,
        // build a slim prepare_edit-shaped bundle. Body, neighbors and a
        // disk-grep callers list — no imports/tests because those need DB
        // dependency tables that are populated only by the LLM indexer.
        const located = await findSymbolOnDisk(project.root_path, symbolName, filePath);
        if (!located) {
          throw new Error(
            `Symbol "${symbolName}" not found. Use search or get_file_skeleton to find the correct symbol name. ` +
              `If the project has not been indexed, call native read_file({ path, symbol: "${symbolName}" }) instead. Do not retry with the same arguments.`,
          );
        }
        const callers = await findCallersOnDisk(
          project.root_path,
          symbolName,
          located.file,
          located.line,
          maxCallers,
        );
        const targetIdx = located.fileSymbols.findIndex(
          (s) => s.name === symbolName && s.line === located.line,
        );
        const neighbors =
          targetIdx >= 0
            ? located.fileSymbols.slice(Math.max(0, targetIdx - 3), targetIdx + 4)
            : located.fileSymbols.slice(0, 6);
        if (asJson) {
          return JSON.stringify({
            symbol: {
              name: symbolName,
              kind: '?',
              signature: null,
              file_path: located.file,
              line: located.line,
            },
            source: 'disk_fallback',
            body: located.body ? { file: located.file, ...located.body } : null,
            callers: {
              total: callers.length,
              shown: callers.length,
              truncated: false,
              items: callers.map((c) => ({ file_path: c.file, line: c.line, context: c.text })),
            },
            neighbors: neighbors.map((n) => ({
              name: n.name,
              kind: n.kind,
              line: n.line,
              is_target: n.name === symbolName && n.line === located.line,
            })),
            imports: [],
            tests_covering: [],
          });
        }
        const sectionsX: string[] = [
          `=== prepare_edit: ${symbolName} ===`,
          '[disk fallback — project not indexed; imports/tests omitted]',
          `file: ${located.file}:${located.body?.start_line ?? located.line}-${located.body?.end_line ?? located.line}`,
        ];
        if (located.body) sectionsX.push('\n[BODY]\n' + located.body.body);
        sectionsX.push(`\n[CALLERS] (${callers.length}, disk-grep)`);
        sectionsX.push(callers.map((c) => `${c.file}:${c.line}: ${c.text}`).join('\n') || 'none');
        sectionsX.push(`\n[NEIGHBORS]`);
        sectionsX.push(
          neighbors
            .map((n) => {
              const marker = n.name === symbolName && n.line === located.line ? ' <- target' : '';
              return `${String(n.line ?? '?').padStart(5)} ${n.kind} ${n.name}${marker}`;
            })
            .join('\n') || 'none',
        );
        return sectionsX.join('\n');
      }
      if (candidates.length > 1 && !filePath) {
        if (asJson) {
          return JSON.stringify({
            error: 'ambiguous',
            symbol_name: symbolName,
            total: candidates.length,
            candidates: candidates.slice(0, 10).map((c) => ({
              file_path: c.file_path,
              line: c.line,
              kind: c.kind,
              signature: c.signature,
            })),
          });
        }
        const list = candidates
          .slice(0, 10)
          .map((c) => `  - ${c.file_path}:${c.line ?? '?'} [${c.kind}] ${c.signature || c.name}`)
          .join('\n');
        return [
          `Ambiguous symbol '${symbolName}' — ${candidates.length} matches. Re-run with file_path to disambiguate:`,
          list,
          candidates.length > 10 ? `... and ${candidates.length - 10} more` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
      sym = candidates[0];
    }

    const sections: string[] = [`=== prepare_edit: ${symbolName} ===`];

    if (sym.line) {
      try {
        const body = extractSymbolBody(project.root_path, sym.file_path, sym.line);
        sections.push(`file: ${body.file}:${body.start_line}-${body.end_line}`);
        sections.push('\n[BODY]\n' + body.body);
      } catch {
        sections.push(`file: ${sym.file_path}:${sym.line}`);
      }
    }

    const allRefs = db.getSymbolCallers(project.id, symbolName);
    const targetDir = sym.file_path.split('/').slice(0, -1).join('/');
    const proximity = (p: string): number => {
      if (p === sym!.file_path) return 0;
      const dir = p.split('/').slice(0, -1).join('/');
      if (dir === targetDir) return 1;
      return 2;
    };
    const sortedRefs = [...allRefs].sort(
      (a, b) => proximity(a.referencing_file_path) - proximity(b.referencing_file_path),
    );
    const shownRefs = sortedRefs.slice(0, maxCallers);
    const truncatedNote =
      allRefs.length > maxCallers
        ? ` (showing ${shownRefs.length}/${allRefs.length}, ordered by proximity — use find_references for the full list)`
        : '';
    sections.push(`\n[CALLERS] (${allRefs.length})${truncatedNote}`);
    sections.push(
      shownRefs
        .map((r) => `${r.referencing_file_path}:${r.line ?? '?'}${r.context ? `: ${r.context}` : ''}`)
        .join('\n') || 'none',
    );

    const fileSyms = db.getSymbolsByFile(project.id, sym.file_path);
    const idx = fileSyms.findIndex((s) => s.name === sym!.name && s.line === sym!.line);
    const neighbors = idx >= 0 ? fileSyms.slice(Math.max(0, idx - 3), idx + 4) : fileSyms.slice(0, 6);
    sections.push(`\n[NEIGHBORS]`);
    sections.push(
      neighbors
        .map((s) => {
          const marker = s.name === sym!.name && s.line === sym!.line ? ' <- target' : '';
          return `${String(s.line ?? '?').padStart(5)} ${s.kind} ${s.name}${marker}`;
        })
        .join('\n'),
    );

    const file = db.getFile(project.id, sym.file_path);
    let imports: string[] = [];
    let testFilePaths: string[] = [];
    if (file) {
      imports = JSON.parse(file.dependencies || '[]') as string[];
      sections.push(`\n[IMPORTS]\n${imports.join(', ') || 'none'}`);

      const dependents = db.getDependents(project.id, file.id);
      const testFiles = dependents.filter((d) => {
        const df = db.getFile(project.id, d.source_file_path);
        return df?.is_test === 1;
      });
      testFilePaths = testFiles.slice(0, 5).map((t) => t.source_file_path);
      sections.push(`\n[TESTS COVERING] (${testFiles.length})`);
      sections.push(testFilePaths.join('\n') || 'none');
    }

    if (asJson) {
      let body: { file: string; start_line: number; end_line: number; body: string } | null = null;
      if (sym.line) {
        try {
          body = extractSymbolBody(project.root_path, sym.file_path, sym.line);
        } catch {
          /* ignore */
        }
      }
      return JSON.stringify({
        symbol: {
          name: sym.name,
          kind: sym.kind,
          signature: sym.signature,
          file_path: sym.file_path,
          line: sym.line,
        },
        body,
        callers: {
          total: allRefs.length,
          shown: shownRefs.length,
          truncated: allRefs.length > maxCallers,
          items: shownRefs.map((r) => ({
            file_path: r.referencing_file_path,
            line: r.line,
            context: r.context,
          })),
        },
        neighbors: neighbors.map((n) => ({
          name: n.name,
          kind: n.kind,
          line: n.line,
          is_target: n.name === sym!.name && n.line === sym!.line,
        })),
        imports,
        tests_covering: testFilePaths,
      });
    }

    return sections.join('\n');
  }),
});
