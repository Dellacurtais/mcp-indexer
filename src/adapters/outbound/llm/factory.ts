import type { ProviderStore } from '../sqlite/provider-store.js';
import { BedrockChatProvider } from './bedrock/chat-provider.js';
import { CopilotChatProvider } from './copilot/chat-provider.js';
import type { ChatProvider } from './interfaces/chat-provider.js';
import type { CreateChatProviderOpts } from './interfaces/factory.js';

export function createChatProvider(store: ProviderStore, opts: CreateChatProviderOpts): ChatProvider {
  const kind = (opts.kind ?? opts.providerId ?? '').toLowerCase();
  if (kind === 'copilot') return new CopilotChatProvider(store, { model: opts.model, providerId: 'copilot' });
  if (kind === 'bedrock')
    return new BedrockChatProvider({ model: opts.model, inference: opts.inference, region: opts.region });
  throw new Error(`unknown chat provider kind: ${kind || '(none)'} (expected 'copilot' or 'bedrock')`);
}
export type { CreateChatProviderOpts } from './interfaces/factory.js';
