import type { ProviderStore } from '../../../sqlite/provider-store.js';
import {
  BedrockTitanEmbeddingService,
  CloudflareEmbeddingService,
  NullEmbeddingService,
} from '../embeddings.js';
import type { EmbeddingService } from '../interfaces/embeddings.js';
import { LocalEmbeddingService } from '../local-embeddings.js';

/**
 * Recognize Cloudflare's response when a batch crosses the model's
 * context window. The canonical payload is:
 *
 *   {"error":"3030: Max context reached 67200 tokens but model supports only 60000"}
 *
 * The 3030 error code is stable but we match on the human phrase too —
 * cheap defense against minor format changes upstream.
 */
export function isContextOverflowError(text: string): boolean {
  if (!text) return false;
  return text.includes('Max context reached') || text.includes('"3030:');
}

/**
 * Recognize the AbortError that `AbortController.abort()` raises through
 * `fetch`. Node's undici uses `DOMException` with `name === 'AbortError'`;
 * some test stubs / polyfills throw plain `Error('aborted')`. Match both.
 */
export function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError') return true;
  return /aborted|abort/i.test(err.message);
}

/**
 * Build an EmbeddingService from the admin-managed embedding_configs table.
 * Priority:
 *   1. Row marked is_default=1 and enabled=1 in provider_store.
 *   2. NullEmbeddingService (no embeddings, search falls back to FTS-only).
 *
 * Legacy .env vars (MCP_INDEX_WORKER_URL/TOKEN) are migrated into the
 * ProviderStore via seedFromEnvIfEmpty() at startup, so they are covered
 * by case 1 after the first run.
 *
 * The function is sync — it only queries SQLite via better-sqlite3 which is
 * synchronous — so callers don't need await.
 */
export function createEmbeddingService(store: ProviderStore | null): EmbeddingService {
  if (store) {
    const cfg = store.getDefaultEmbedding();
    if (cfg) {
      if (cfg.kind === 'cloudflare') {
        const c = cfg.config as { workerUrl?: string; workerToken?: string };
        if (c.workerUrl) return new CloudflareEmbeddingService(c.workerUrl, c.workerToken ?? '');
      }
      if (cfg.kind === 'bedrock') {
        const c = cfg.config as {
          region?: string;
          modelId?: string;
          accessKeyId?: string;
          secretAccessKey?: string;
          sessionToken?: string;
        };
        if (c.region && c.accessKeyId && c.secretAccessKey) {
          return new BedrockTitanEmbeddingService({
            region: c.region,
            modelId: c.modelId,
            accessKeyId: c.accessKeyId,
            secretAccessKey: c.secretAccessKey,
            sessionToken: c.sessionToken,
          });
        }
      }
      if (cfg.kind === 'local') {
        const c = cfg.config as { model?: string; cacheDir?: string };
        return new LocalEmbeddingService({ model: c.model, cacheDir: c.cacheDir });
      }
    }
  }

  return new NullEmbeddingService();
}
