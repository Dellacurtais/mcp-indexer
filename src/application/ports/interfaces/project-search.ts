import type { HybridSearchResult, SearchMode, SearchType } from '../../../domain/code/interfaces/index.js';
import type { SearchResponse } from '../../../domain/code/interfaces/search-result.js';
import type { CodeOptions } from './code-corpus.js';

export interface ProjectSearchInput {
  projectId?: number;
  rootPath?: string;
  query?: string;
  type?: SearchType;
  mode?: SearchMode;
  limit?: number;
}

export interface ProjectSearchActions {
  search(input: ProjectSearchInput): Promise<SearchResponse>;
}

export interface CodeSearchEngine {
  search(projectId: number, name: string, query: string, options: CodeOptions): Promise<HybridSearchResult[]>;
}

export interface ProjectSearchSession {
  name: string;
  fileCount: number;
  search(query: string, options: CodeOptions): Promise<HybridSearchResult[]>;
}

export type WithProjectSearch = <T>(
  root: string,
  work: (session: ProjectSearchSession) => Promise<T>,
) => Promise<T>;
