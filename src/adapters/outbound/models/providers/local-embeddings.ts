import { createIdleResource, type IdleResource } from '../../../../domain/code/utils/idle-disposer.js';
import { BATCH, DEFAULT_MODEL } from './constants/local-embeddings.js';
import type { EmbeddingService } from './embeddings.js';
import type { FeatureExtractor } from './interfaces/local-embeddings.js';
import { resolveModelCacheDir } from './model-cache.js';
import { resolveOnnxIdleTtlMs } from './onnx-idle.js';

export class LocalEmbeddingService implements EmbeddingService {
  private model: string;
  private cacheDir?: string;
  private lease: IdleResource<FeatureExtractor>;

  constructor(opts?: { model?: string; cacheDir?: string; idleTtlMs?: number }) {
    this.model = opts?.model || DEFAULT_MODEL;
    // Only the explicit admin override is stored; the auto default
    // (~/.mcp/models) is resolved lazily at load time via resolveModelCacheDir.
    this.cacheDir = opts?.cacheDir;
    // The session used to live forever after first use; the idle lease
    // evicts it after a quiet period and re-creates lazily. `acquire`
    // refcounts, so a dispose can never land mid-inference.
    this.lease = createIdleResource<FeatureExtractor>({
      name: `local-embeddings(${this.model})`,
      idleTtlMs: resolveOnnxIdleTtlMs(opts?.idleTtlMs),
      create: () => this.loadExtractor(),
      destroy: async (p) => {
        await p.dispose();
      },
    });
  }

  /**
   * Perf-monitor introspection: which model and whether the ONNX session
   * is currently resident in memory (the weights are native allocations —
   * they show in RSS, never in the JS heap).
   */
  diagnostics(): { model: string; loaded: boolean } {
    return { model: this.model, loaded: this.lease.isLoaded() };
  }

  private async loadExtractor(): Promise<FeatureExtractor> {
    let mod: {
      pipeline: (task: string, model: string) => Promise<unknown>;
      env?: Record<string, unknown>;
    };
    try {
      const modName = '@huggingface/transformers';
      mod = (await import(/* @vite-ignore */ modName)) as typeof mod;
    } catch (e) {
      throw new Error(
        `Local embeddings require @huggingface/transformers. ` +
          `Install it with: pnpm add @huggingface/transformers (${(e as Error).message})`,
      );
    }
    // Auto-resolve (and create) ~/.mcp/models unless overridden. No env
    // var or manual folder setup required.
    if (mod.env) (mod.env as { cacheDir?: string }).cacheDir = resolveModelCacheDir(this.cacheDir);
    return (await mod.pipeline('feature-extraction', this.model)) as unknown as FeatureExtractor;
  }

  /** transformers.js doesn't surface token counts; estimate for cost parity. */
  private estimateTokens(texts: string[]): number {
    return texts.reduce((sum, t) => sum + Math.ceil(t.length / 4), 0);
  }

  async embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }> {
    if (texts.length === 0) return { vectors: [], tokens: 0 };
    // The whole multi-batch loop runs inside ONE acquire — eviction can
    // never strike between batches of the same embed() call.
    return this.lease.acquire(async (extractor) => {
      const vectors: number[][] = [];
      for (let i = 0; i < texts.length; i += BATCH) {
        const batch = texts.slice(i, i + BATCH).map((t) => `passage: ${t}`);
        const out = await extractor(batch, { pooling: 'mean', normalize: true });
        vectors.push(...out.tolist());
      }
      return { vectors, tokens: this.estimateTokens(texts) };
    });
  }

  async embedQuery(text: string): Promise<{ vector: number[]; tokens: number }> {
    return this.lease.acquire(async (extractor) => {
      const out = await extractor([`query: ${text}`], { pooling: 'mean', normalize: true });
      const vector = out.tolist()[0] ?? [];
      return { vector, tokens: this.estimateTokens([text]) };
    });
  }

  /** Release the ONNX session now (shutdown). The next embed reloads lazily. */
  async dispose(): Promise<void> {
    await this.lease.dispose();
  }

  fingerprint(): string {
    return `local:${this.model}`;
  }

  maxConcurrency(): number {
    // CPU-bound single ONNX pipeline session — concurrent embed() calls
    // would serialize on the session anyway and only raise peak memory.
    return 1;
  }
}
