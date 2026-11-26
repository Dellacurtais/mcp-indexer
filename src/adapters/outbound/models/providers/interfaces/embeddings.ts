export interface EmbeddingService {
  embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }>;
  embedQuery(text: string): Promise<{ vector: number[]; tokens: number }>;
  /**
   * Stable id of the model + backend (e.g. `cloudflare:bge-m3`,
   * `local:Xenova/multilingual-e5-small`). Optional so test fakes don't need
   * it; the indexer uses it to detect a model change and trigger a re-embed.
   */
  fingerprint?(): string;
  /**
   * How many `embed()` calls this backend tolerates in flight at once.
   * Optional hint consumed by the indexer's batch runner; absent → 1
   * (sequential). Network-bound backends benefit from > 1; a CPU-bound
   * single-session backend (local ONNX) must stay at 1.
   */
  maxConcurrency?(): number;
  /**
   * Release process-held resources (local ONNX sessions). Optional —
   * network backends and test fakes have nothing to free. Implementations
   * must tolerate further calls after dispose (lazy re-create).
   */
  dispose?(): Promise<void>;
}
