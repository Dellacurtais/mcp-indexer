import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';

/**
 * Abstraction over the vector database. Swapping Cloudflare Vectorize for
 * Qdrant, Pinecone or Bedrock+OpenSearch is a matter of implementing this
 * four-method surface. The factory `createVectorStore()` picks the concrete
 * class based on admin-managed configs (ProviderStore) with a legacy .env
 * fallback for backwards compatibility.
 */
export interface VectorStore {
  /**
   * Upsert records into `namespace` (code-per-project / docs-per-collection —
   * see `@ctx/shared/vector-namespace`). `undefined` = the shared/default
   * namespace (legacy behavior), so callers that don't namespace keep working.
   */
  upsert(records: VectorRecord[], namespace?: string): Promise<number>;
  search(
    queryVector: number[],
    options?: { topK?: number; filter?: Record<string, string>; namespace?: string },
  ): Promise<VectorMatch[]>;
  deleteByIds(ids: string[], namespace?: string): Promise<number>;
  /**
   * Drop EVERY vector in a namespace in one shot. Optional — only backends with
   * a native primitive implement it (sqlite-vec column delete, Qdrant
   * drop-collection, Pinecone delete-namespace). Backends without one (e.g.
   * Cloudflare Vectorize, which has no delete-by-metadata) omit it; callers
   * fall back to per-id `deleteByIds` using DB-tracked vector ids.
   */
  deleteNamespace?(namespace: string): Promise<number>;
  isAvailable(): Promise<boolean>;
}

/**
 * OpenSearch adapter (managed service or Serverless) — canonical backend for
 * the Bedrock Titan embeddings path. Authenticates via AWS SigV4 using the
 * official `@opensearch-project/opensearch` client loaded dynamically so
 * users who don't need it don't pay the dep cost.
 *
 * The index is created lazily on first upsert with a k-NN mapping whose
 * `dimension` matches the incoming vectors (1024 for Titan v2, 768 for
 * BGE-M3). If the index already exists with a different dimension the
 * upsert fails — reindex requires dropping and recreating.
 */
export interface OpenSearchClientShape {
  indices: {
    exists: (args: { index: string }) => Promise<{ statusCode: number }>;
    create: (args: { index: string; body: unknown }) => Promise<unknown>;
  };
  bulk: (args: { body: unknown[] }) => Promise<{ body: { errors: boolean; items: unknown[] } }>;
  search: (args: { index: string; body: unknown }) => Promise<{
    body: { hits: { hits: Array<{ _id: string; _score: number; _source: Record<string, unknown> }> } };
  }>;
  delete: (args: { index: string; id: string }) => Promise<unknown>;
  deleteByQuery?: (args: { index: string; body: unknown }) => Promise<unknown>;
  ping: () => Promise<unknown>;
}
