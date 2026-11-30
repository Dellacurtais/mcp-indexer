export interface ScannerIgnore {
  /** True when the relative path must be skipped (binary, ignored, hard-excluded). */
  ignores(relPath: string): boolean;
}
