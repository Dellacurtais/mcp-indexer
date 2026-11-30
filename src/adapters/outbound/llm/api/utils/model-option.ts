import { API_CHAT_PROVIDERS } from '../../../../../domain/providers/constants/api-providers.js';
import type { ApiChatProviderId } from '../../../../../domain/providers/interfaces/chat-providers.js';
import type { ModelOption } from '../../../../../domain/providers/interfaces/models.js';
import { apiModelPrice } from '../../../../../domain/providers/utils/chat-providers.js';
import { TOKENS_PER_MILLION } from '../constants/endpoints.js';
import type { ApiModel } from '../interfaces/protocol.js';

export function usableChatModel(provider: ApiChatProviderId, model: ApiModel): boolean {
  if (!model?.id) return false;
  if (provider === 'openrouter') return model.supported_parameters?.includes('tools') ?? true;
  if (provider === 'openai') return model.id.startsWith('gpt-') || model.id.startsWith('o');
  return true;
}

export function modelOption(provider: ApiChatProviderId, model: ApiModel): ModelOption {
  const input = Number(model.pricing?.prompt);
  const output = Number(model.pricing?.completion);
  const price =
    Number.isFinite(input) && input >= 0 && Number.isFinite(output) && output >= 0
      ? { inPerMTok: input * TOKENS_PER_MILLION, outPerMTok: output * TOKENS_PER_MILLION }
      : apiModelPrice(provider, model.id);
  return {
    id: model.id,
    label: model.display_name ?? model.name ?? model.id,
    provider: API_CHAT_PROVIDERS[provider].label,
    needsInference: false,
    resolvedId: model.id,
    supportsStream: false,
    price,
  };
}
