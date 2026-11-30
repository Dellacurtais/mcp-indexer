import type { VectorStore } from '../../../application/ports/interfaces/legacy-vector-store.js';
import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';
import { stableU64 } from '../sqlite/utils/vectors.js';

/**
 * Qdrant adapter — lightweight, self-hosted option for local dev (`docker run
 * -p 6333:6333 qdrant/qdrant`). Talks to the REST API directly; no SDK dep.
 *
 * The collection is created lazily on the first upsert with a dimension
 * derived from the incoming vectors. If the collection already exists with a
 * different dimension the upsert fails loudly — callers should drop and
 * recreate via the admin UI.
 */
export class QdrantVectorStore implements VectorStore {
  private baseUrl: string;
  private apiKey?: string;
  private collection: string;
  private ensured = false;

  constructor(opts: { url: string; collection?: string; apiKey?: string }) {
    this.baseUrl = opts.url.replace(/\/$/, '');
    this.collection = opts.collection ?? 'mcp_code_index';
    this.apiKey = opts.apiKey;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) h['api-key'] = this.apiKey;
    return h;
  }

  private async ensureCollection(dim: number): Promise<void> {
    if (this.ensured) return;
    const check = await fetch(`${this.baseUrl}/collections/${this.collection}`, {
      headers: this.headers(),
    });
    if (check.status === 404) {
      const create = await fetch(`${this.baseUrl}/collections/${this.collection}`, {
        method: 'PUT',
        headers: this.headers(),
        body: JSON.stringify({
          vectors: { size: dim, distance: 'Cosine' },
        }),
      });
      if (!create.ok) {
        throw new Error(`Qdrant create collection failed: ${create.status} ${await create.text()}`);
      }
    }
    this.ensured = true;
  }

  async upsert(records: VectorRecord[], namespace?: string): Promise<number> {
    if (records.length === 0) return 0;
    await this.ensureCollection(records[0].values.length);

    // Qdrant requires numeric or UUID ids. We keep the string id in the
    // payload and hash it to a stable u64 for the point id. The `namespace`
    // rides in the payload and is filtered/deleted natively — one collection,
    // no per-id-delete-needs-collection foot-gun.
    const points = records.map((r) => ({
      id: stableU64(r.id),
      vector: r.values,
      payload: { ...r.metadata, _id: r.id, ...(namespace ? { namespace } : {}) },
    }));

    const resp = await fetch(`${this.baseUrl}/collections/${this.collection}/points?wait=true`, {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ points }),
    });
    if (!resp.ok) {
      throw new Error(`Qdrant upsert failed: ${resp.status} ${await resp.text()}`);
    }
    return records.length;
  }

  async search(
    queryVector: number[],
    options?: { topK?: number; filter?: Record<string, string>; namespace?: string },
  ): Promise<VectorMatch[]> {
    const must: Array<{ key: string; match: { value: string } }> = [];
    if (options?.filter) {
      for (const [key, value] of Object.entries(options.filter)) must.push({ key, match: { value } });
    }
    if (options?.namespace) must.push({ key: 'namespace', match: { value: options.namespace } });
    const body: Record<string, unknown> = {
      vector: queryVector,
      limit: options?.topK ?? 20,
      with_payload: true,
    };
    if (must.length > 0) body.filter = { must };

    const resp = await fetch(`${this.baseUrl}/collections/${this.collection}/points/search`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      throw new Error(`Qdrant search failed: ${resp.status} ${await resp.text()}`);
    }
    const data = (await resp.json()) as {
      result: Array<{ id: number | string; score: number; payload: Record<string, unknown> }>;
    };
    return data.result.map((r) => {
      const payload = r.payload ?? {};
      const stringId = (payload._id as string) ?? String(r.id);
      const meta: Record<string, string> = {};
      for (const [k, v] of Object.entries(payload)) {
        if (k === '_id') continue;
        if (v === null || v === undefined) continue;
        meta[k] = typeof v === 'string' ? v : String(v);
      }
      return { id: stringId, score: r.score, metadata: meta };
    });
  }

  // Point ids are globally unique within the collection, so per-id delete is
  // namespace-agnostic (unlike Pinecone where ids are namespace-scoped).
  async deleteByIds(ids: string[], _namespace?: string): Promise<number> {
    if (ids.length === 0) return 0;
    const points = ids.map((id) => stableU64(id));
    const resp = await fetch(`${this.baseUrl}/collections/${this.collection}/points/delete?wait=true`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ points }),
    });
    if (!resp.ok) {
      throw new Error(`Qdrant delete failed: ${resp.status} ${await resp.text()}`);
    }
    return ids.length;
  }

  /** Drop every point in a namespace via Qdrant's native filter-delete. */
  async deleteNamespace(namespace: string): Promise<number> {
    const resp = await fetch(`${this.baseUrl}/collections/${this.collection}/points/delete?wait=true`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ filter: { must: [{ key: 'namespace', match: { value: namespace } }] } }),
    });
    if (resp.status === 404) return 0;
    if (!resp.ok) {
      throw new Error(`Qdrant namespace delete failed: ${resp.status} ${await resp.text()}`);
    }
    return 1;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const resp = await fetch(`${this.baseUrl}/`, {
        headers: this.headers(),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return resp.ok;
    } catch {
      return false;
    }
  }
}
