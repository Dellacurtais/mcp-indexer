import type { HybridSearchResult } from '../../../domain/code/interfaces/index.js';
import type { SearchResponse } from '../../../domain/code/interfaces/search-result.js';
import type { CodeQueryOptions } from './code-corpus.js';

export interface ProjectSearchInput extends CodeQueryOptions {
  projectId?: number;
  rootPath?: string;
  query?: string;
}

export interface ProjectSearchActions {
  search(input: ProjectSearchInput): Promise<SearchResponse>;
}

export interface CodeSearchEngine {
  search(
    projectId: number,
    name: string,
    query: string,
    options: CodeQueryOptions,
  ): Promise<HybridSearchResult[]>;
}

export interface ProjectSearchSession {
  name: string;
  fileCount: number;
  search(query: string, options: CodeQueryOptions): Promise<HybridSearchResult[]>;
}

export type WithProjectSearch = <T>(
  root: string,
  work: (session: ProjectSearchSession) => Promise<T>,
) => Promise<T>;
