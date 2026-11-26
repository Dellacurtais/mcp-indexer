import { BedrockChatProvider } from '../adapters/outbound/llm/bedrock/chat-provider.js';
import { BedrockRuntimePool } from '../adapters/outbound/llm/bedrock/runtime-pool.js';
import { CopilotChatProvider } from '../adapters/outbound/llm/copilot/chat-provider.js';
import { GithubCopilotAuthorization } from '../adapters/outbound/llm/copilot/github-authorization.js';
import type { ChatProvider } from '../adapters/outbound/llm/interfaces/chat-provider.js';
import type { CreateChatProviderOpts } from '../adapters/outbound/llm/interfaces/factory.js';
import { SqliteCopilotAccount } from '../adapters/outbound/sqlite/copilot-account-repository.js';
import type { ProviderStore } from '../adapters/outbound/sqlite/provider-store.js';
import { CopilotAccess } from '../application/providers/copilot-access.js';

const bedrockRuntimes = new BedrockRuntimePool();

export function createCopilotChat(store: ProviderStore, model?: string): CopilotChatProvider {
  const account = new SqliteCopilotAccount((operation) => operation(store));
  return new CopilotChatProvider(new CopilotAccess(account, new GithubCopilotAuthorization()), model);
}

export function createChatProvider(store: ProviderStore, opts: CreateChatProviderOpts): ChatProvider {
  const kind = (opts.kind ?? opts.providerId ?? '').toLowerCase();
  if (kind === 'copilot') return createCopilotChat(store, opts.model);
  if (kind === 'bedrock')
    return new BedrockChatProvider(
      { model: opts.model, inference: opts.inference, region: opts.region },
      bedrockRuntimes,
    );
  throw new Error('unknown chat provider kind: ' + (kind || '(none)') + " (expected 'copilot' or 'bedrock')");
}
