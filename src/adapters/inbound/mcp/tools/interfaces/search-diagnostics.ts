/** Subset of EmbeddingCoverage the trailer needs (lazy — only on zero/degraded results). */
export interface CoverageCounts {
  files_total: number;
  files_embedded: number;
  /**
   * Files whose semantic layer (LLM summary/embeddings) lags current content
   * — structurally re-indexed by the watcher/auto-index but not yet seen by
   * a full run. Optional: older callers don't compute it.
   */
  files_semantic_stale?: number;
}
