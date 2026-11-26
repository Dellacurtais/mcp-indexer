import {
  BedrockAnalysisService,
  ChatBackedAnalysisService,
  MockAnalysisService,
} from '../adapters/outbound/models/enrichment/analysis.js';
import type { AnalysisProvider } from '../adapters/outbound/models/enrichment/interfaces/analysis.js';
import { createCopilotChat } from './chat-provider.js';
import type { EnrichmentProviderOptions } from './interfaces/enrichment.js';

export function createAnalysisService(opts: EnrichmentProviderOptions): AnalysisProvider | null {
  const kind = (opts.kind ?? process.env.CODE_CONTEXT_ANALYSIS ?? '').toLowerCase();
  if (kind === 'mock') return new MockAnalysisService();
  if (kind === 'bedrock') {
    return new BedrockAnalysisService({
      model: opts.model ?? process.env.CODE_CONTEXT_ANALYSIS_MODEL,
      inference: opts.inference ?? process.env.CODE_CONTEXT_ANALYSIS_INFERENCE === '1',
    });
  }
  if (kind === 'copilot') {
    if (!opts.store || !opts.store.getOAuth('copilot')) {
      process.stderr.write('[code-context] Copilot not connected — run: code-context login copilot\n');
      return null;
    }
    const model = opts.model ?? process.env.CODE_CONTEXT_ANALYSIS_MODEL ?? 'gpt-4o-mini';
    return new ChatBackedAnalysisService(createCopilotChat(opts.store, model));
  }
  return null;
}
