import type { Project } from '../../domain/code/interfaces/index.js';
import type { CodeQueryOptions } from '../ports/interfaces/code-corpus.js';
import type {
  CodeDiscoveryActions,
  DiagnosticSearch,
  DiscoveryRepository,
  SearchCoverage,
} from '../ports/interfaces/code-discovery.js';
import { codeSearchLimit } from './utils/search-options.js';
import { GLOBAL_SEARCH_CANDIDATES_PER_PROJECT } from './constants/search.js';

export class DiscoverCode implements CodeDiscoveryActions {
  constructor(
    private readonly repo: DiscoveryRepository,
    private readonly engine: DiagnosticSearch,
  ) {}
  async search(project: Project, query: string, options: CodeQueryOptions) {
    const result = await this.engine.searchWithDiag(project.id, project.name, query, options);
    let coverage: SearchCoverage | undefined;
    if (!result.results.length) {
      try {
        coverage = {
          ...this.repo.getEmbeddingCoverage(project.id),
          files_semantic_stale: this.repo.countSemanticStale(project.id),
        };
      } catch {
        /* Coverage is optional on legacy databases. */
      }
    }
    return { ...result, coverage };
  }
  async global(query: string, requestedLimit?: number) {
    const limit = codeSearchLimit(requestedLimit);
    const perProject = requestedLimit === undefined ? GLOBAL_SEARCH_CANDIDATES_PER_PROJECT : limit;
    const hits = [];
    for (const p of this.repo.listProjects()) {
      const rows = await this.engine.search(p.id, p.name, query, { limit: perProject });
      hits.push(...rows.map((row) => ({ ...row, projectName: p.name })));
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  concepts(id: number, concept: string) {
    return this.repo.getFilesByConcept(id, concept);
  }
  byKind(id: number, kind: string, limit?: number) {
    return this.repo.listSymbolsByKind(id, kind, codeSearchLimit(limit));
  }
}
