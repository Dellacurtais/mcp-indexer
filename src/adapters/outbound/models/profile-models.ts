import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelPort } from '../../../application/ports/interfaces/semantic-index.js';
import type { SemanticProfile } from '../../../domain/retrieval/profiles.js';
import { vectorSpace } from '../../../domain/retrieval/utils/vector-space.js';
import type { Extractor } from './interfaces/profile-models.js';
import { RemoteProfileModels } from './remote-profile-models.js';
import { LocalReranker } from './providers/local-reranker.js';
import { resolveModelCacheDir } from './providers/model-cache.js';

import { sharedModelCache } from './utils/profile-models.js';

export class ProfileModels implements ModelPort {
  constructor(
    private readonly cache = sharedModelCache,
    private readonly remote = new RemoteProfileModels(),
  ) {}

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
  async embed(profile: SemanticProfile, inputs: string[], query: boolean): Promise<number[][]> {
    const prefix = profile.protocol === 'e5' ? (query ? 'query: ' : 'passage: ') : '';
    const texts = inputs.map((t) => prefix + t);
    if (profile.provider === 'remote') return this.remote.embed(profile, texts, query);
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
    if (profile.rerankEndpoint) return this.remote.rerank(profile, query, candidates);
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
