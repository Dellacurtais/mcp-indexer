export interface IndexFilesStructuralOptions {
  ignorePatterns?: string[];
  maxFileSizeKB?: number;
}

export interface IndexFilesStructuralResult {
  indexed: number;
  skippedUnchanged: number;
  skippedIgnored: number;
  /** Paths that turned out missing/oversized on disk and were removed. */
  removed: number;
  errors: number;
}
