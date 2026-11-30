export interface ScanOptions {
  maxFiles?: number;
  /**
   * Liveness callback for the (otherwise silent) walk. `scanned` is files seen
   * so far; `total` is 0 until the candidate list is known (glob phase), then
   * the candidate count (stat phase). Throttled here by count — the service
   * coalesces again by time before it reaches the UI.
   */
  onScanProgress?: (scanned: number, total: number) => void;
}
