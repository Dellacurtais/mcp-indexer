export interface UpsertStructuralData {
  /** Project-relative, forward-slash path (scanner form). */
  path: string;
  language: string;
  size: number;
  lineCount: number;
  contentHash: string;
  /**
   * Import strings from tree-sitter (same shape files.upsert stores).
   * Omitted (language unsupported) → existing values are preserved on
   * UPDATE; INSERT defaults to empty.
   */
  dependencies?: string[];
  internalDeps?: string[];
  externalDeps?: string[];
  mtimeMs?: number | null;
}

export interface EnrichTarget {
  path: string;
  content_hash: string;
  language: string;
  line_count: number;
  indegree: number;
}
