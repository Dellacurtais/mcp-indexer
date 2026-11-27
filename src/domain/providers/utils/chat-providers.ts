import { API_CHAT_PROVIDERS, UNLISTED_MODEL_PRICE } from '../constants/api-providers.js';
import type { ApiChatProviderId, ChatProviderId } from '../interfaces/chat-providers.js';

export function isApiChatProvider(id: string): id is ApiChatProviderId {
  return Object.hasOwn(API_CHAT_PROVIDERS, id);
}

export function isChatProvider(id: string): id is ChatProviderId {
  return id === 'copilot' || id === 'bedrock' || id === 'chatgpt' || isApiChatProvider(id);
}

export function apiModelPrice(provider: ApiChatProviderId, model: string) {
  if (provider === 'openrouter' && model.endsWith(':free')) return { inPerMTok: 0, outPerMTok: 0 };
  const { defaultModel, defaultPrice } = API_CHAT_PROVIDERS[provider];
  return model === defaultModel || model.startsWith(defaultModel + '-') ? defaultPrice : UNLISTED_MODEL_PRICE;
}
