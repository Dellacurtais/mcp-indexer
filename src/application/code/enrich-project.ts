import type { AnalysisProvider } from '../ports/interfaces/analysis-provider.js';
import type {
  EnrichActions,
  EnrichEvent,
  EnrichOpts,
  EnrichmentWorkspace,
} from '../ports/interfaces/enrichment.js';
import { classifyLayer } from '../../domain/code/utils/architecture.js';
import {
  MAX_CHARS,
  MAX_SYNTHESIS_SUMMARIES,
  ENRICH_LIMIT,
  ENRICH_MIN_LINES,
} from './constants/enrichment.js';
import { errorMessage } from '../providers/utils/error-message.js';

export class EnrichProject implements EnrichActions {
  constructor(private readonly open: (root: string) => EnrichmentWorkspace) {}
  async execute(root: string, opts: EnrichOpts, emit: (event: EnrichEvent) => void) {
    const w = this.open(root);
    try {
      if (!w.store.count()) return emit({ type: 'unindexed', root: w.root });
      const limit = opts.limit ?? ENRICH_LIMIT;
      const targets = w.store
        .targets(limit * 2)
        .filter((t) => t.line_count >= (opts.minLines ?? ENRICH_MIN_LINES))
        .slice(0, limit);
      if (!targets.length) return emit({ type: 'empty' });
      if (opts.dryRun) {
        const model = opts.model ?? w.defaultModel,
          price = w.estimate(model);
        const tokens = targets.reduce((sum, t) => sum + Math.min(t.line_count * 50, MAX_CHARS) / 4 + 90, 0);
        return emit({
          type: 'estimate',
          model,
          targets,
          cost: (tokens * price.inPerMTok + 150 * targets.length * price.outPerMTok) / 1e6,
        });
      }
      const provider = w.provider(opts);
      if (!provider) return emit({ type: 'unconfigured' });
      const budget = opts.budget ?? w.defaultBudget;
      const summaries: Array<{ path: string; summary: string; layer: string }> = [];
      let spent = 0;
      emit({ type: 'started', total: targets.length, model: provider.name + ':' + provider.model, budget });
      for (const t of targets) {
        if (spent >= budget) {
          emit({ type: 'budget', budget, done: summaries.length, total: targets.length });
          break;
        }
        let content: string;
        try {
          content = w.read(t.path).slice(0, MAX_CHARS);
        } catch {
          continue;
        }
        let analysis;
        try {
          analysis = await provider.analyze({ path: t.path, language: t.language, content });
        } catch (e) {
          const message = errorMessage(e);
          emit({ type: 'skipped', path: t.path, message });
          if (/access denied|credential|model id|inference profile|requires @aws-sdk/i.test(message)) break;
          continue;
        }
        const layer = analysis.layer !== 'unknown' ? analysis.layer : classifyLayer(t.path);
        const cost = this.cost(provider, analysis);
        w.store.file(t, { layer, summary: analysis.summary, concepts: analysis.concepts }, cost);
        spent += cost.costUsd;
        summaries.push({ path: t.path, summary: analysis.summary, layer });
        emit({ type: 'progress', done: summaries.length, total: targets.length, spent });
      }
      emit({ type: 'completed', done: summaries.length, spent });
      if (opts.synthesize && summaries.length && spent < budget) {
        try {
          const result = await provider.synthesize(w.name, summaries.slice(0, MAX_SYNTHESIS_SUMMARIES));
          if (result.text) w.store.summary(result.text, this.cost(provider, result));
          emit({ type: 'synthesis', text: result.text });
        } catch (e) {
          emit({ type: 'synthesis-error', message: errorMessage(e) });
        }
      }
      emit({ type: 'finished' });
    } finally {
      await w.close();
    }
  }
  private cost(provider: AnalysisProvider, usage: { inputTokens: number; outputTokens: number }) {
    const price = provider.price();
    return {
      provider: provider.name,
      model: provider.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: (usage.inputTokens * price.inPerMTok + usage.outputTokens * price.outPerMTok) / 1e6,
    };
  }
}
