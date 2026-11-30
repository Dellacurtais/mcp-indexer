import { ProviderApiTransport } from '../adapters/outbound/llm/api/api-transport.js';
import { AnthropicChatProvider } from '../adapters/outbound/llm/api/anthropic-chat.js';
import { OpenAiChatProvider } from '../adapters/outbound/llm/api/openai-chat.js';
import { OpenRouterChatProvider } from '../adapters/outbound/llm/api/openrouter-chat.js';
import type { ChatProvider } from '../application/ports/interfaces/chat-provider.js';
import type { ApiChatProviderId } from '../domain/providers/interfaces/chat-providers.js';

export function createApiChatProvider(provider: ApiChatProviderId, model?: string): ChatProvider {
  const api = new ProviderApiTransport(provider);
  switch (provider) {
    case 'openrouter':
      return new OpenRouterChatProvider(api, model);
    case 'openai':
      return new OpenAiChatProvider(api, model);
    case 'anthropic':
      return new AnthropicChatProvider(api, model);
  }
}
