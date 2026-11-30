import type {
  DBFile,
  DBSymbol,
  HybridSearchResult,
  SearchMode,
  SearchType,
} from '../../../domain/code/interfaces/index.js';
import type { MatchedSymbolBody } from './matched-symbol-body.js';
import type { IndexItem, Neighbor, VectorKind } from '../../../domain/retrieval/profiles.js';
export interface CodeOptions {
  mode?: SearchMode;
  type?: SearchType;
  limit?: number;
  languages?: string[];
  excludeLanguages?: string[];
}
export interface CodeQueryOptions extends Omit<CodeOptions, 'languages' | 'excludeLanguages'> {
  languages?: string | string[];
  excludeLanguages?: string | string[];
}
export interface CodeCorpus {
  lexical(
    id: number,
    query: string,
    type: SearchType,
    limit: number,
    options: CodeOptions,
  ): HybridSearchResult[];
  matchedBodies(id: number, matches: MatchedSymbolBody[]): Promise<Map<number, string>>;
  hydrate(id: number, entity: string): DBFile | DBSymbol | undefined;
  graph(id: number, primary: HybridSearchResult[], type: SearchType): HybridSearchResult[];
  items(id: number, root: string): Promise<IndexItem[]>;
  legacy(id: number, name: string, text: string, kinds: VectorKind[], limit: number): Promise<Neighbor[]>;
}
export interface SearchDiagnostics {
  vectorAvailable: boolean;
  embeddingAvailable: boolean;
  vectorError?: string;
  generation?: number;
  queryVariants?: string[];
  vectorRawMatches?: number;
  vectorRehydrated?: number;
  ftsCount?: number;
  rankedCandidates?: number;
  plannerMode?: 'fts' | 'hybrid' | 'vector';
  plannerReason?: string;
  graphExpansionCount?: number;
  contentCount?: number;
  recentFilesCount?: number;
  rerankError?: string;
  rerankBodyCount?: number;
  expansionError?: string;
}
export interface QueryExpander {
  expand(query: string): Promise<string | undefined>;
}
