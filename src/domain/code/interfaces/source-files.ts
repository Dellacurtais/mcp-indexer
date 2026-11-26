export interface SymbolBody {
  file: string;
  start_line: number;
  end_line: number;
  body: string;
}

export interface GrepHit {
  file: string;
  line: number;
  text: string;
}

/**
 * Regex-based skeleton extractor — used as fallback when DB symbols are sparse.
 */
export interface SkeletonEntry {
  line: number;
  kind: string;
  name: string;
  signature: string;
}
