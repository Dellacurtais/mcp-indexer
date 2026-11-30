import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createIdleResource, type IdleResource } from '../../../../domain/code/utils/idle-disposer.js';
import { BATCH, DEFAULT_MODEL } from './constants/local-reranker.js';
import type { CrossEncoder, SeqClassModel, Tokenizer } from './interfaces/local-reranker.js';
import type { RerankCandidate, RerankResult, RerankerService } from './interfaces/reranker-types.js';
import { resolveModelCacheDir } from './model-cache.js';
import { resolveOnnxIdleTtlMs } from './onnx-idle.js';
import { sigmoid } from './utils/local-reranker.js';

export class LocalReranker implements RerankerService {
  readonly name = 'local';
  private model: string;
  private cacheDir?: string;
  private lease: IdleResource<CrossEncoder>;

  constructor(opts?: { model?: string; cacheDir?: string; idleTtlMs?: number }) {
    this.model = opts?.model || DEFAULT_MODEL;
    // Only the explicit admin override is stored here; the auto default
    // (~/.mcp/models) is resolved lazily at load time via resolveModelCacheDir.
    this.cacheDir = opts?.cacheDir;
    // bge-reranker-base is the biggest local model (~250MB+) — the idle
    // lease evicts it after a quiet period instead of pinning it for the
    // whole desktop session. `acquire` refcounts; no dispose mid-inference.
    this.lease = createIdleResource<CrossEncoder>({
      name: `local-reranker(${this.model})`,
      idleTtlMs: resolveOnnxIdleTtlMs(opts?.idleTtlMs),
      create: () => this.loadEncoder(),
      destroy: async (enc) => {
        await enc.model.dispose();
      },
    });
  }

  private async loadEncoder(): Promise<CrossEncoder> {
    let mod: {
      AutoTokenizer: { from_pretrained: (m: string, options?: object) => Promise<unknown> };
      AutoModelForSequenceClassification: {
        from_pretrained: (m: string, options?: object) => Promise<unknown>;
      };
      env?: Record<string, unknown>;
    };
    try {
      const modName = '@huggingface/transformers';
      mod = (await import(/* @vite-ignore */ modName)) as typeof mod;
    } catch (e) {
      throw new Error(
        `Local reranking requires @huggingface/transformers. ` +
          `Install it with: pnpm add @huggingface/transformers (${(e as Error).message})`,
      );
    }
    // Auto-resolve (and create) ~/.mcp/models unless overridden. No env
    // var or manual folder setup required.
    if (mod.env) (mod.env as { cacheDir?: string }).cacheDir = resolveModelCacheDir(this.cacheDir);
    const cache = resolveModelCacheDir(this.cacheDir);
    const installed = join(cache, this.model);
    const modelId = existsSync(join(installed, 'config.json')) ? installed : this.model;
    const [tokenizer, model] = await Promise.all([
      mod.AutoTokenizer.from_pretrained(modelId, { cache_dir: cache }),
      mod.AutoModelForSequenceClassification.from_pretrained(modelId, {
        cache_dir: cache,
        dtype: 'fp32',
        device: 'cpu',
        session_options: { intraOpNumThreads: 4, interOpNumThreads: 1 },
      }),
    ]);
    return { tokenizer: tokenizer as Tokenizer, model: model as SeqClassModel };
  }

  /**
   * Score each candidate against the query with a cross-encoder, then return
   * the top-K sorted by score descending. Degrades to RRF order on any error
   * so a missing/incompatible model never breaks search.
   */
  async rerank(query: string, candidates: RerankCandidate[], topK = 10): Promise<RerankResult[]> {
    if (candidates.length === 0) return [];

    // The whole scoring loop runs inside ONE acquire — eviction can never
    // strike between batches of the same rerank() call.
    return await this.lease.acquire(async (encoder) => {
      const scored: RerankResult[] = [];
      for (let i = 0; i < candidates.length; i += BATCH) {
        const batch = candidates.slice(i, i + BATCH);
        const inputs = encoder.tokenizer(
          batch.map(() => query),
          { text_pair: batch.map((c) => c.text), padding: true, truncation: true },
        );
        const { logits } = await encoder.model(inputs);
        const rows = logits.tolist();
        for (let j = 0; j < batch.length; j++) {
          // bge-reranker emits a single relevance logit per pair; sigmoid → 0-1.
          const logit = rows[j]?.[0] ?? 0;
          scored.push({
            id: batch[j].id,
            score: sigmoid(logit),
            originalScore: batch[j].originalScore,
          });
        }
      }
      return scored.sort((a, b) => b.score - a.score).slice(0, topK);
    });
  }

  /** Release the ONNX session now (shutdown). The next rerank reloads lazily. */
  async dispose(): Promise<void> {
    await this.lease.dispose();
  }
}
