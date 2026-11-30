import type { DBFile, DBSymbol } from './code.js';

export type SearchHit =
  | { type: 'file'; score: number; data: DBFile }
  | { type: 'symbol'; score: number; data: DBSymbol };

export interface SearchResponse {
  results: SearchHit[];
  error?: string;
  project?: string;
}
