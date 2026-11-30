import {
  BedrockAnalysisService,
  ChatBackedAnalysisService,
  MockAnalysisService,
} from '../adapters/outbound/models/enrichment/analysis.js';
import type { AnalysisProvider } from '../adapters/outbound/models/enrichment/interfaces/analysis.js';
import { isApiChatProvider } from '../domain/providers/utils/chat-providers.js';
import { createApiChatProvider } from './api-chat-provider.js';
import { createChatGptProvider } from './chatgpt-provider.js';
import { createCopilotChat } from './chat-provider.js';
import type { EnrichmentProviderOptions } from './interfaces/enrichment.js';

export function createAnalysisService(opts: EnrichmentProviderOptions): AnalysisProvider | null {
  const configured = process.env.CODE_CONTEXT_ANALYSIS?.trim().toLowerCase() ?? '';
  const kind = opts.kind?.trim().toLowerCase() || configured;
  const model =
    opts.model?.trim() ||
    (!configured || configured === kind ? process.env.CODE_CONTEXT_ANALYSIS_MODEL?.trim() : undefined);
  if (isApiChatProvider(kind)) return new ChatBackedAnalysisService(createApiChatProvider(kind, model));
  if (kind === 'chatgpt') return new ChatBackedAnalysisService(createChatGptProvider(model));
  if (kind === 'mock') return new MockAnalysisService();
  if (kind === 'bedrock') {
    return new BedrockAnalysisService({
      model,
      inference: opts.inference ?? process.env.CODE_CONTEXT_ANALYSIS_INFERENCE === '1',
    });
  }
  if (kind === 'copilot') {
    if (!opts.store || !opts.store.getOAuth('copilot')) return null;
    return new ChatBackedAnalysisService(createCopilotChat(opts.store, model));
  }
  return null;
}
