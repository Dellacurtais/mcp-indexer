import type { VectorStore } from '../../../../application/ports/interfaces/legacy-vector-store.js';
import { CloudflareVectorStore } from '../../vector-stores/cloudflare.js';
import { NullVectorStore } from '../../vector-stores/null.js';
import { OpenSearchVectorStore } from '../../vector-stores/opensearch.js';
import { PineconeVectorStore } from '../../vector-stores/pinecone.js';
import { QdrantVectorStore } from '../../vector-stores/qdrant.js';
import type { ProviderStore } from '../provider-store.js';
import { SqliteVecVectorStore, defaultSqliteVecPath } from '../sqlite-vec-store.js';

/**
 * Deterministic string → u64 hash. Qdrant accepts either UUIDs or unsigned
 * integers as point ids; we hash the string id (e.g. "s_abc123") to a stable
 * 63-bit number so reindexing the same symbol updates the same point.
 */
export function stableU64(s: string): number {
  // FNV-1a 64-bit folded to 53-bit safe integer (JS can't hold full u64).
  let h = BigInt('0xcbf29ce484222325');
  const prime = BigInt('0x100000001b3');
  const mask = BigInt('0xffffffffffffffff');
  for (let i = 0; i < s.length; i++) {
    h = ((h ^ BigInt(s.charCodeAt(i))) * prime) & mask;
  }
  // Clamp to Number.MAX_SAFE_INTEGER range.
  return Number(h & BigInt('0x1fffffffffffff'));
}

/**
 * Build a VectorStore from the admin-managed vector_store_configs table,
 * Priority:
 *   1. Row marked is_default=1, enabled=1 in provider_store.vector_store_configs
 *   2. NullVectorStore — search degrades to FTS-only
 *
 * Legacy .env vars are migrated into the ProviderStore via seedFromEnvIfEmpty()
 * at startup, so they are covered by case 1 after the first run.
 *
 * Returning `null` is no longer needed: callers should check isAvailable() or
 * instanceof NullVectorStore if they need to branch.
 */
export function createVectorStore(store: ProviderStore | null): VectorStore {
  if (
    store &&
    typeof (store as unknown as { getDefaultVectorStore?: unknown }).getDefaultVectorStore === 'function'
  ) {
    const cfg = (
      store as unknown as {
        getDefaultVectorStore: () => { kind: string; config: Record<string, unknown> } | null;
      }
    ).getDefaultVectorStore();
    if (cfg) {
      if (cfg.kind === 'cloudflare') {
        const c = cfg.config as { workerUrl?: string; workerToken?: string };
        if (c.workerUrl) return new CloudflareVectorStore(c.workerUrl, c.workerToken ?? '');
      }
      if (cfg.kind === 'qdrant') {
        const c = cfg.config as { url?: string; collection?: string; apiKey?: string };
        if (c.url) return new QdrantVectorStore({ url: c.url, collection: c.collection, apiKey: c.apiKey });
      }
      if (cfg.kind === 'pinecone') {
        const c = cfg.config as { host?: string; apiKey?: string; namespace?: string };
        if (c.host && c.apiKey) {
          return new PineconeVectorStore({
            host: c.host,
            apiKey: c.apiKey,
            namespace: c.namespace,
          });
        }
      }
      if (cfg.kind === 'sqlite-vec') {
        const c = cfg.config as { path?: string };
        return new SqliteVecVectorStore({ path: c.path || defaultSqliteVecPath() });
      }
      if (cfg.kind === 'bedrock-opensearch') {
        const c = cfg.config as {
          endpoint?: string;
          region?: string;
          indexName?: string;
          accessKeyId?: string;
          secretAccessKey?: string;
          sessionToken?: string;
          serviceName?: 'es' | 'aoss';
        };
        if (c.endpoint && c.region) {
          return new OpenSearchVectorStore({
            endpoint: c.endpoint,
            region: c.region,
            indexName: c.indexName,
            accessKeyId: c.accessKeyId,
            secretAccessKey: c.secretAccessKey,
            sessionToken: c.sessionToken,
            serviceName: c.serviceName,
          });
        }
      }
    }
  }

  return new NullVectorStore();
}
