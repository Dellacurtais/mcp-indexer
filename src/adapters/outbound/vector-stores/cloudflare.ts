import type { VectorStore } from '../../../application/ports/interfaces/legacy-vector-store.js';
import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';

export class CloudflareVectorStore implements VectorStore {
  private workerUrl: string;
  private authToken: string;
  // Vectorize enforces DIFFERENT per-request caps on upsert vs delete:
  //
  //   - upsert: ~1000 vectors per call (and a 10 MB body cap — usually
  //     the body limit hits first for high-dim vectors).
  //   - deleteByIds: hard cap of 100 ids per call (returns
  //     `VECTOR_DELETE_ERROR (code = 40007): too many ids in payload;
  //     max id count is 100`). Reported by the user as a 500 from the
  //     proxy Worker on a 534-id retry burst.
  //
  // Keeping a single `batchSize` for both meant any cleanup pass with
  // 100+ orphan vectors would crash. Two named constants make the
  // intent obvious and prevent a future "bump batch size to speed up
  // upsert" from re-introducing the delete bug.
  private upsertBatchSize = 1000;
  private deleteBatchSize = 100;

  constructor(workerUrl: string, authToken: string) {
    this.workerUrl = workerUrl.replace(/\/$/, '');
    this.authToken = authToken;
  }

  async upsert(records: VectorRecord[], namespace?: string): Promise<number> {
    if (records.length === 0) return 0;

    // Vectorize has no native namespaces; we stamp `namespace` into each
    // vector's metadata and filter on it at query time. Requires a metadata
    // index on `namespace` in Vectorize:
    //   wrangler vectorize create-metadata-index <index> --propertyName namespace --type string
    const stamped = namespace
      ? records.map((r) => ({ ...r, metadata: { ...r.metadata, namespace } }))
      : records;

    let totalCount = 0;

    for (let i = 0; i < stamped.length; i += this.upsertBatchSize) {
      const batch = stamped.slice(i, i + this.upsertBatchSize);

      const response = await fetch(`${this.workerUrl}/upsert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ vectors: batch }),
      });

      if (!response.ok) {
        throw new Error(`Vectorize upsert error: ${response.status} ${await response.text()}`);
      }

      const data = (await response.json()) as { count: number };
      totalCount += data.count;
    }

    return totalCount;
  }

  async search(
    queryVector: number[],
    options?: { topK?: number; filter?: Record<string, string>; namespace?: string },
  ): Promise<VectorMatch[]> {
    const filter = options?.namespace
      ? { ...(options.filter ?? {}), namespace: options.namespace }
      : options?.filter;
    const response = await fetch(`${this.workerUrl}/search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.authToken}`,
      },
      body: JSON.stringify({
        vector: queryVector,
        topK: options?.topK ?? 20,
        filter,
      }),
    });

    if (!response.ok) {
      throw new Error(`Vectorize search error: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as { matches: VectorMatch[] };
    return data.matches;
  }

  // Namespace is ignored: Vectorize ids are globally unique and it has no
  // delete-by-metadata, so per-id delete is the only path (callers pass
  // DB-tracked ids). No deleteNamespace() for the same reason.
  async deleteByIds(ids: string[], _namespace?: string): Promise<number> {
    if (ids.length === 0) return 0;

    let totalCount = 0;

    for (let i = 0; i < ids.length; i += this.deleteBatchSize) {
      const batch = ids.slice(i, i + this.deleteBatchSize);

      const response = await fetch(`${this.workerUrl}/delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ ids: batch }),
      });

      if (!response.ok) {
        throw new Error(`Vectorize delete error: ${response.status} ${await response.text()}`);
      }

      const data = (await response.json()) as { count: number };
      totalCount += data.count;
    }

    return totalCount;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);

      const response = await fetch(`${this.workerUrl}/health`, {
        signal: controller.signal,
      });

      clearTimeout(timeout);
      if (!response.ok) return false;

      const data = (await response.json()) as { ok: boolean };
      return data.ok === true;
    } catch {
      return false;
    }
  }
}
