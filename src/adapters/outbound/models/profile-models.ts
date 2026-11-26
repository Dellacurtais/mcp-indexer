import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelPort } from '../../../application/ports/interfaces/semantic-index.js';
import type { SemanticProfile } from '../../../domain/retrieval/profiles.js';
import { vectorSpace } from '../../../domain/retrieval/utils/vector-space.js';
import type { Extractor } from './interfaces/profile-models.js';
import type { EmbeddingResponse, RerankingResponse } from './interfaces/remote-inference.js';
import { LocalReranker } from './providers/local-reranker.js';
import { resolveModelCacheDir } from './providers/model-cache.js';

import { sharedModelCache } from './utils/profile-models.js';

export class ProfileModels implements ModelPort {
  constructor(private readonly cache = sharedModelCache) {}

  private local(profile: SemanticProfile): Promise<Extractor> {
    const key = vectorSpace(profile);
    let pending = this.cache.extractors.get(key);
    if (!pending) {
      pending = (async () => {
        const { pipeline } = await import('@huggingface/transformers');
        const cache = resolveModelCacheDir();
        const installed =
          profile.protocol === 'granite' && process.env.MCP_GRANITE_MODEL_DIR
            ? process.env.MCP_GRANITE_MODEL_DIR
            : join(cache, profile.model);
        const path = existsSync(join(installed, 'config.json')) ? installed : profile.model;
        const opts = {
          cache_dir: cache,
          revision: profile.revision,
          dtype: profile.protocol === 'granite' ? ('q8' as const) : ('fp32' as const),
          device: 'cpu' as const,
          session_options: { intraOpNumThreads: 4, interOpNumThreads: 1 },
        };
        return (await pipeline('feature-extraction', path, opts)) as unknown as Extractor;
      })();
      this.cache.extractors.set(key, pending);
      pending.catch(() => {
        if (this.cache.extractors.get(key) === pending) this.cache.extractors.delete(key);
      });
    }
    return pending;
  }
  private async request<T>(url: string, profile: SemanticProfile, payload: object): Promise<T> {
    const token = profile.keyEnv && process.env[profile.keyEnv];
    if (profile.keyEnv && !token) throw Error('Missing credential variable ' + profile.keyEnv);
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error('Model provider returned HTTP ' + response.status);
    return response.json();
  }
  async embed(profile: SemanticProfile, inputs: string[], query: boolean): Promise<number[][]> {
    const prefix = profile.protocol === 'e5' ? (query ? 'query: ' : 'passage: ') : '';
    const texts = inputs.map((t) => prefix + t);
    if (profile.provider === 'remote') {
      const body = await this.request<EmbeddingResponse>(profile.endpoint!, profile, {
        model: profile.model,
        input: texts,
      });
      if (!Array.isArray(body.data)) throw Error('Missing embedding data');
      return body.data
        .sort((a: { index: number }, b: { index: number }) => a.index - b.index)
        .map((r: { embedding: number[] }) => r.embedding);
    }
    const extractor = await this.local(profile);
    const output = await extractor(texts, {
      pooling: profile.protocol === 'granite' ? 'cls' : 'mean',
      normalize: true,
    });
    return output.tolist();
  }
  async rerank(
    profile: SemanticProfile,
    query: string,
    candidates: { id: string; text: string }[],
  ): Promise<string[]> {
    if (!profile.reranker || candidates.length < 2) return candidates.map((c) => c.id);
    if (profile.rerankEndpoint) {
      const body = await this.request<RerankingResponse>(profile.rerankEndpoint, profile, {
        model: profile.reranker,
        query,
        documents: candidates.map((c) => c.text),
        top_n: candidates.length,
      });
      return body.results.map((r: { index: number }) => candidates[r.index]?.id).filter(Boolean);
    }
    let ranker = this.cache.rankers.get(profile.reranker);
    if (!ranker) {
      ranker = new LocalReranker({ model: profile.reranker });
      this.cache.rankers.set(profile.reranker, ranker);
    }
    return (
      await ranker.rerank(
        query,
        candidates.map((c, i) => ({ ...c, originalScore: 1 / (1 + i) })),
        candidates.length,
      )
    ).map((r) => r.id);
  }
}
export { disposeModels } from './utils/profile-models.js';
