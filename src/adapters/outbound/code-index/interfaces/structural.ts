export interface StructuralProgress {
  current: number;
  total: number;
  currentFile: string;
  /** 'scanning' (silent tree walk, total may be 0) vs 'indexing' (per-file pass). */
  phase?: 'scanning' | 'indexing';
}

export interface StructuralIndexOptions {
  onProgress?: (p: StructuralProgress) => void;
  /** Cooperative abort — remaining files are skipped, run finishes as failed. */
  signal?: AbortSignal;
  /** Candidate-count gate: above this the run bails with `aborted: 'too_large'` (project untouched). */
  maxFiles?: number;
  /**
   * Escape hatch for the empty-scan anti-wipe guard (manual reindex only):
   * a scan that finds ZERO files but would remove existing rows is treated
   * as a misconfiguration (wrong root_path, aggressive ignore, unmounted
   * drive) and aborted — wiping a good index is far worse than staleness.
   */
  allowEmptyWipe?: boolean;
  concurrency?: number;
  ignorePatterns?: string[];
  maxFileSizeKB?: number;
}

export interface StructuralIndexResult {
  runId?: number;
  totalFiles: number;
  indexed: number;
  removed: number;
  skipped: number;
  errorCount: number;
  durationMs: number;
  aborted?: 'too_large' | 'signal' | 'empty_scan';
}
