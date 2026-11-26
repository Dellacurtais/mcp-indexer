import type { SymbolCatalog, FileCatalog } from '../../ports/interfaces/code-navigation.js';
import type { Project, DBSymbol } from '../../../domain/code/interfaces/index.js';
import type {
  ReadSymbolsActions,
  SymbolBodyOptions,
  SymbolNeighborsOptions,
} from '../../ports/interfaces/read-symbols.js';
import type { CodeSource } from '../../ports/interfaces/code-source.js';
import type { CodeSearchEngine } from '../../ports/interfaces/project-search.js';
export class ReadSymbols implements ReadSymbolsActions {
  constructor(
    private readonly catalog: SymbolCatalog & FileCatalog,
    private readonly files: CodeSource,
    private readonly engine: CodeSearchEngine,
  ) {}
  body(project: Project, input: SymbolBodyOptions) {
    const symbolName = input.symbolName;
    const filePath = input.filePath;
    const asJson = input.format === 'json';

    let sym: DBSymbol | undefined;
    let ambiguityNote = '';
    if (filePath) {
      sym = this.catalog.findSymbolByName(project.id, symbolName, { filePath });
    } else {
      const candidates = this.catalog.findSymbolsByName(project.id, symbolName);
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
      targetLine = this.files.declaration(project.root_path, targetFile, symbolName);
      if (targetLine) usedFallback = true;
    }
    if (!targetFile || !targetLine) {
      const allFiles = this.catalog.listFiles(project.id).map((f) => f.path);
      const located = this.files.locateSymbolInFiles(project.root_path, allFiles, symbolName);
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
      const result = this.files.extractSymbolBody(project.root_path, targetFile, targetLine);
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
  }

  async neighbors(input: SymbolNeighborsOptions) {
    // Resolve the owning project DB for the surrogate id (central when absent).
    const seedProject = input.projectName ? this.catalog.getProjectByName(input.projectName) : undefined;
    const sym = this.catalog.getSymbolById(input.symbolId, seedProject?.id);
    if (!sym)
      throw new Error(
        `Symbol with id ${input.symbolId} not found. Use search or get_file_skeleton to find valid symbol IDs. Do not retry with the same symbol_id.`,
      );

    const project = this.catalog.getProject(sym.project_id);
    if (!project) return 'Project not found for this symbol.';

    // Build the query text using the same template the indexer uses for
    // body embeddings — maximizes vector-space proximity to the seed.
    const queryText = `${sym.kind} ${sym.name}\n${sym.signature ?? ''}\n${sym.comment ?? ''}`;
    const limit = Number(input.limit ?? 10);
    const hits = await this.engine.search(project.id, project.name, queryText, {
      mode: 'vector',
      type: 'symbols',
      limit: Math.min(100, limit + 1),
    });
    const neighbors = hits
      .filter((r) => r.id !== sym.id)
      .slice(0, limit)
      .map((r) => {
        const n = this.catalog.getSymbolById(r.id, project.id)!;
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
  }
}
