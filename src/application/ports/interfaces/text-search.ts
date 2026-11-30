import type { DBFile, Project } from '../../../domain/code/interfaces/index.js';
export interface TextMatch {
  file: string;
  line: number;
  text: string;
}
export interface TextSearchInput {
  pattern: string;
  literal?: boolean;
  caseSensitive?: boolean;
  language?: string;
  layer?: string;
  glob?: string;
  limit?: number;
}
export interface TextSearchResult {
  hits: TextMatch[];
  invalidPattern: boolean;
  indexed: number;
  matched: number;
  scanned: number;
  capped: boolean;
  source: 'index' | 'content' | 'disk';
}
export interface TextSearchActions {
  search(project: Project, input: TextSearchInput): Promise<TextSearchResult>;
}
export interface TextSearchIndex {
  listFiles(id: number, language?: string): DBFile[];
  searchFileContents(id: number, match: string, limit: number): { path: string }[];
}
export interface TextSearchFiles {
  grep(root: string, paths: string[], pattern: RegExp, limit: number): TextMatch[];
  scan(root: string, glob?: string): Promise<string[]>;
}
