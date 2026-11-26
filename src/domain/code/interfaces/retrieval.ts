import type { DBFile, DBSymbol } from './code.js';

// ─── Search ───────────────────────────────────────────────────────

/**
 * `auto` is the planner-routed mode: the heuristics in
 * `core/search/planner.ts` pick the cheapest backend that still
 * answers the query well (fts for symbol lookups, hybrid+expanded
 * for natural-language questions). The other values are still
 * accepted for callers that want to force a specific path.
 */
export type SearchMode = 'fts' | 'vector' | 'hybrid' | 'auto';

export type SearchType = 'files' | 'symbols' | 'all';

export interface HybridSearchResult {
  id: number;
  type: 'file' | 'symbol';
  score: number;
  fts_rank: number | null;
  vector_score: number | null;
  data: DBFile | DBSymbol;
}

export interface SearchOptions {
  mode: SearchMode;
  type: SearchType;
  limit: number;
}

// ─── Vectors ──────────────────────────────────────────────────────

export interface VectorRecord {
  id: string;
  values: number[];
  metadata: Record<string, string>;
}

export interface VectorMatch {
  id: string;
  score: number;
  metadata: Record<string, string>;
}

// ─── File Scanner ─────────────────────────────────────────────────

export interface ScannedFile {
  path: string;
  relativePath: string;
  /**
   * NOT populated by the scanner anymore — content is read lazily by
   * `processFile`, so the scan's peak memory is O(1 file) instead of the
   * whole changed set. Still present for tests/fixtures that inject it.
   */
  content?: string;
  hash: string;
  sizeBytes: number;
  lineCount: number;
  /** fs.stat mtime (ms) captured at scan time; persisted via files.mtime_ms. */
  mtimeMs?: number;
  /**
   * Mapper tier — `core`, `support`, or `on_demand`. `excluded` files
   * never reach this stage, so the field is one of the three positive
   * tiers. Optional for backwards compatibility; older callers ignore.
   */
  tier?: 'core' | 'support' | 'on_demand';
  /** Why the mapper picked this tier — surfaced in cost dashboards. */
  mapperReason?: string;
}

/** How each scanned file was classified — doubles as test observability. */
export interface ScanStats {
  /** Unchanged proven by mtime+size alone — zero bytes read. */
  statOnly: number;
  /** Files read + hashed (stat differed, or no stored mtime yet). */
  hashed: number;
  /** Skipped via stat size before any read. */
  skippedTooLarge: number;
  /** Listed by the glob but excluded by ignore rules (gitignore/.mcpindexignore/hard excludes). */
  ignored?: number;
}

export interface ScanResult {
  toIndex: ScannedFile[];
  unchanged: string[];
  toRemove: string[];
  /** Candidate files seen before an early abort, or the final candidate count. */
  totalFiles?: number;
  /** Early scan abort; lets callers bail before mutating project index state. */
  aborted?: 'too_large';
  stats?: ScanStats;
}

// ─── Index Result ─────────────────────────────────────────────────

/** Per-phase wall-clock + peak process RSS sampled during an index run. */
export interface RunPhaseTelemetry {
  scan_ms: number;
  analyze_ms: number;
  embed_ms: number;
  sweep_ms: number;
  peak_rss_mb: number;
}

export interface IndexResult {
  runId: number;
  totalFiles: number;
  indexedFiles: number;
  skippedFiles: number;
  errorCount: number;
  durationMs: number;
  costUsd: number;
  phases?: RunPhaseTelemetry;
}
