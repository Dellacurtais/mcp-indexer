import type { VectorStore } from '../../../application/ports/interfaces/legacy-vector-store.js';
import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';

/**
 * Pinecone adapter — talks directly to the per-index host over REST (no SDK
 * dep). Pinecone serverless requires the fully-qualified index host URL
 * (e.g. `https://my-index-abcd123.svc.us-east-1-aws.pinecone.io`) which the
 * user gets from the Pinecone console after creating the index. The index
 * must already exist with the correct dimension/metric — unlike Qdrant and
 * OpenSearch we don't auto-create because Pinecone also requires the user to
 * pick a cloud/region pod tier, which is out of scope for this tool.
 *
 * Namespaces are used for multi-tenancy: the `namespace` option partitions
 * records within one index (empty string = default namespace).
 */
export class PineconeVectorStore implements VectorStore {
  private host: string;
  private apiKey: string;
  private namespace: string;

  constructor(opts: { host: string; apiKey: string; namespace?: string }) {
    this.host = opts.host.replace(/\/$/, '');
    // Pinecone expects the bare host; accept full URLs and strip the scheme.
    if (this.host.startsWith('http://') || this.host.startsWith('https://')) {
      // keep as-is — fetch handles both
    } else {
      this.host = `https://${this.host}`;
    }
    this.apiKey = opts.apiKey;
    this.namespace = opts.namespace ?? '';
  }

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Api-Key': this.apiKey,
      'X-Pinecone-API-Version': '2025-01',
    };
  }

  /** Effective Pinecone namespace: the per-call namespace wins; the
   *  constructor namespace (if any) is kept as a prefix for shared indexes. */
  private ns(namespace?: string): string {
    if (!namespace) return this.namespace;
    return this.namespace ? `${this.namespace}__${namespace}` : namespace;
  }

  async upsert(records: VectorRecord[], namespace?: string): Promise<number> {
    if (records.length === 0) return 0;
    // Pinecone caps a single upsert request at 2MB / ~100 vectors for large
    // dims. Batch to 100 to stay well under the limit.
    const batchSize = 100;
    let total = 0;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const vectors = batch.map((r) => ({
        id: r.id,
        values: r.values,
        // Pinecone metadata must be flat (string|number|boolean|string[])
        metadata: r.metadata,
      }));
      const resp = await fetch(`${this.host}/vectors/upsert`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ vectors, namespace: this.ns(namespace) }),
      });
      if (!resp.ok) {
        throw new Error(`Pinecone upsert failed: ${resp.status} ${await resp.text()}`);
      }
      const data = (await resp.json()) as { upsertedCount?: number };
      total += data.upsertedCount ?? batch.length;
    }
    return total;
  }

  async search(
    queryVector: number[],
    options?: { topK?: number; filter?: Record<string, string>; namespace?: string },
  ): Promise<VectorMatch[]> {
    const body: Record<string, unknown> = {
      vector: queryVector,
      topK: options?.topK ?? 20,
      includeMetadata: true,
      includeValues: false,
      namespace: this.ns(options?.namespace),
    };
    if (options?.filter && Object.keys(options.filter).length > 0) {
      // Pinecone uses Mongo-style filter expressions: {field: {$eq: value}}.
      const filter: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(options.filter)) {
        filter[k] = { $eq: v };
      }
      body.filter = filter;
    }

    const resp = await fetch(`${this.host}/query`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      throw new Error(`Pinecone query failed: ${resp.status} ${await resp.text()}`);
    }
    const data = (await resp.json()) as {
      matches: Array<{ id: string; score: number; metadata?: Record<string, unknown> }>;
    };
    return data.matches.map((m) => {
      const metadata: Record<string, string> = {};
      for (const [k, v] of Object.entries(m.metadata ?? {})) {
        if (v === null || v === undefined) continue;
        metadata[k] = typeof v === 'string' ? v : String(v);
      }
      return { id: m.id, score: m.score, metadata };
    });
  }

  async deleteByIds(ids: string[], namespace?: string): Promise<number> {
    if (ids.length === 0) return 0;
    // Pinecone accepts up to 1000 ids per delete call.
    const batchSize = 1000;
    for (let i = 0; i < ids.length; i += batchSize) {
      const batch = ids.slice(i, i + batchSize);
      const resp = await fetch(`${this.host}/vectors/delete`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ ids: batch, namespace: this.ns(namespace) }),
      });
      if (!resp.ok) {
        throw new Error(`Pinecone delete failed: ${resp.status} ${await resp.text()}`);
      }
    }
    return ids.length;
  }

  /** Delete every vector in a namespace (Pinecone's native deleteAll). */
  async deleteNamespace(namespace: string): Promise<number> {
    const resp = await fetch(`${this.host}/vectors/delete`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ deleteAll: true, namespace: this.ns(namespace) }),
    });
    // 404 = namespace doesn't exist → nothing to delete.
    if (resp.status === 404) return 0;
    if (!resp.ok) {
      throw new Error(`Pinecone deleteAll failed: ${resp.status} ${await resp.text()}`);
    }
    return 1;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const resp = await fetch(`${this.host}/describe_index_stats`, {
        method: 'POST',
        headers: this.headers(),
        body: '{}',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return resp.ok;
    } catch {
      return false;
    }
  }
}
