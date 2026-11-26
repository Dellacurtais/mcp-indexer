import { join } from 'node:path';
import type { DBSymbol } from '../../../../../domain/code/interfaces/index.js';
import {
  extractSymbolBody,
  findSymbolDeclLine,
  locateSymbolInFiles,
} from '../../../../outbound/filesystem/code-reader.js';
import { defineTool } from '../../tool.js';
import { withProject } from '../utils/project-tool.js';

export const get_symbol_body = defineTool({
  name: 'get_symbol_body',
  description:
    'Extract just the body (line range) of a symbol — token-cheap alternative to reading the whole file.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: { type: 'string', description: 'Optional, for disambiguation' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
  handler: withProject((args, { db }, project) => {
    const symbolName = args.symbol_name as string;
    const filePath = args.file_path as string | undefined;
    const asJson = args.format === 'json';

    let sym: DBSymbol | undefined;
    let ambiguityNote = '';
    if (filePath) {
      sym = db.findSymbolByName(project.id, symbolName, { filePath });
    } else {
      const candidates = db.findSymbolsByName(project.id, symbolName);
      if (candidates.length > 1 && asJson) {
        return JSON.stringify({
          error: 'ambiguous',
          symbol_name: symbolName,
          total: candidates.length,
          candidates: candidates.slice(0, 10).map((c) => ({
            file_path: c.file_path,
            line: c.line,
            kind: c.kind,
          })),
        });
      }
      sym = candidates[0];
      // Text mode previously returned the first of N defs silently — surface the
      // ambiguity like find_references/prepare_edit do.
      if (candidates.length > 1) {
        ambiguityNote =
          `[note] '${symbolName}' is defined in ${candidates.length} files — showing the first; pass file_path to pick another:\n` +
          candidates
            .slice(0, 8)
            .map((c) => `  - ${c.file_path}:${c.line ?? '?'} [${c.kind}]`)
            .join('\n') +
          '\n\n';
      }
    }

    let targetFile: string | null = sym?.file_path ?? filePath ?? null;
    let targetLine: number | null = sym?.line ?? null;
    let usedFallback = false;

    if (targetFile && !targetLine) {
      targetLine = findSymbolDeclLine(join(project.root_path, targetFile), symbolName);
      if (targetLine) usedFallback = true;
    }
    if (!targetFile || !targetLine) {
      const allFiles = db.listFiles(project.id).map((f) => f.path);
      const located = locateSymbolInFiles(project.root_path, allFiles, symbolName);
      if (located) {
        targetFile = located.file;
        targetLine = located.line;
        usedFallback = true;
      }
    }
    if (!targetFile || !targetLine) {
      throw new Error(
        `Symbol "${symbolName}" not found. Use search or get_file_skeleton to find the correct symbol name. ` +
          `If you already know the file path but the index is stale, call native read_file({ path, symbol: "${symbolName}" }) — it runs the same regex+brace fallback straight from disk. Do not retry with the same arguments.`,
      );
    }
    try {
      const result = extractSymbolBody(project.root_path, targetFile, targetLine);
      if (asJson) {
        return JSON.stringify({
          symbol_name: symbolName,
          file_path: result.file,
          start_line: result.start_line,
          end_line: result.end_line,
          body: result.body,
          used_fallback: usedFallback,
        });
      }
      const note = usedFallback ? ' [regex fallback]' : '';
      return `${ambiguityNote}${result.file}:${result.start_line}-${result.end_line}${note}\n\n${result.body}`;
    } catch (e) {
      const msg = (e as Error).message;
      return asJson ? JSON.stringify({ error: 'read_failed', message: msg }) : `Failed to read body: ${msg}`;
    }
  }),
});

export const semantic_neighbors = defineTool({
  name: 'semantic_neighbors',
  description:
    'Find top-K symbols semantically similar to a given symbol using vector search. Useful for discovering related implementations, helpers, or wrappers — complements grep_code when names differ but behavior is similar. Requires vector coverage (see get_project_pulse).',
  inputSchema: {
    type: 'object',
    properties: {
      symbol_id: {
        type: 'number',
        description: 'Seed symbol id. Use search_by_kind or get_file_skeleton to discover ids.',
      },
      project_name: {
        type: 'string',
        description:
          'Project that owns the symbol — needed to resolve the id when per-project DBs are split.',
      },
      limit: { type: 'number', description: 'Max neighbors to return (default 10)' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the vector index changed since a previous fetch. Default false.',
      },
    },
    required: ['symbol_id'],
  },
  handler: async (args, { db, hybridSearch }) => {
    // Resolve the owning project DB for the surrogate id (central when absent).
    const seedProject = args.project_name ? db.getProjectByName(args.project_name as string) : undefined;
    const sym = db.getSymbolById(args.symbol_id as number, seedProject?.id);
    if (!sym)
      throw new Error(
        `Symbol with id ${args.symbol_id} not found. Use search or get_file_skeleton to find valid symbol IDs. Do not retry with the same symbol_id.`,
      );

    const project = db.getProject(sym.project_id);
    if (!project) return 'Project not found for this symbol.';

    // Build the query text using the same template the indexer uses for
    // body embeddings — maximizes vector-space proximity to the seed.
    const queryText = `${sym.kind} ${sym.name}\n${sym.signature ?? ''}\n${sym.comment ?? ''}`;
    const limit = Number(args.limit ?? 10);
    const hits = await hybridSearch.search(project.id, project.name, queryText, {
      mode: 'vector',
      type: 'symbols',
      limit: Math.min(100, limit + 1),
    });
    const neighbors = hits
      .filter((r) => r.id !== sym.id)
      .slice(0, limit)
      .map((r) => {
        const n = db.getSymbolById(r.id, project.id)!;
        return n.file_path + ':' + n.line + ' ' + n.kind + ' ' + n.name;
      });

    if (neighbors.length === 0) {
      return `No semantic neighbors found for ${sym.kind} ${sym.name}. Vector coverage may be incomplete — try reindexing.`;
    }

    return [
      `# Semantic neighbors of ${sym.kind} \`${sym.name}\` (${sym.file_path}:${sym.line ?? '?'})`,
      '',
      ...neighbors,
    ].join('\n');
  },
});
