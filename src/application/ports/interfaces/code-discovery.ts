import type { DBFile, DBSymbol, HybridSearchResult, Project } from '../../../domain/code/interfaces/index.js';
import type { DocHit, DocScope, DocSearchResult } from '../../../domain/documentation/interfaces/model.js';
import type { CodeQueryOptions, SearchDiagnostics } from './code-corpus.js';
import type { CodeSearchEngine } from './project-search.js';

export interface SearchCoverage {
  files_total: number;
  files_embedded: number;
  files_semantic_stale?: number;
}
export interface DiagnosticSearch extends CodeSearchEngine {
  searchWithDiag(
    id: number,
    name: string,
    query: string,
    options: CodeQueryOptions,
  ): Promise<{ results: HybridSearchResult[]; diagnostics: SearchDiagnostics }>;
}
export interface DiscoveryRepository {
  listProjects(): Project[];
  getEmbeddingCoverage(id: number): SearchCoverage;
  countSemanticStale(id: number): number;
  getFilesByConcept(id: number, concept: string): DBFile[];
  listSymbolsByKind(id: number, kind: string, limit: number): DBSymbol[];
  getSymbolsByFile(id: number, path: string): DBSymbol[];
}
export interface CodeDiscoveryActions {
  search(
    project: Project,
    query: string,
    options: CodeQueryOptions,
  ): Promise<{ results: HybridSearchResult[]; diagnostics: SearchDiagnostics; coverage?: SearchCoverage }>;
  global(query: string, limit?: number): Promise<(HybridSearchResult & { projectName: string })[]>;
  concepts(id: number, concept: string): DBFile[];
  byKind(id: number, kind: string, limit?: number): DBSymbol[];
}
export interface DocumentSearch {
  search(scope: DocScope, query: string, options: { limit?: number }): Promise<DocSearchResult>;
}
export interface ContextPack {
  docs?: DocHit[];
  code?: HybridSearchResult[];
  skeletons: { path: string; symbols: DBSymbol[] }[];
}
export interface ContextActions {
  collect(project: Project, query: string, sources?: unknown, limit?: number): Promise<ContextPack>;
}
