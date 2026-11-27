import { OPENROUTER_KEY_ENV } from '../../retrieval/constants/openrouter.js';
import type { ApiChatProviderId, ApiChatProviderInfo, TokenPrice } from '../interfaces/chat-providers.js';

export const OPENAI_KEY_ENV = 'OPENAI_API_KEY';
export const ANTHROPIC_KEY_ENV = 'ANTHROPIC_API_KEY';

export const API_CHAT_PROVIDERS = {
  openrouter: {
    label: 'OpenRouter',
    keyEnv: OPENROUTER_KEY_ENV,
    defaultModel: 'openai/gpt-4.1-mini',
    defaultPrice: { inPerMTok: 0.4, outPerMTok: 1.6 },
  },
  openai: {
    label: 'OpenAI API',
    keyEnv: OPENAI_KEY_ENV,
    defaultModel: 'gpt-4.1-mini',
    defaultPrice: { inPerMTok: 0.4, outPerMTok: 1.6 },
  },
  anthropic: {
    label: 'Anthropic API',
    keyEnv: ANTHROPIC_KEY_ENV,
    defaultModel: 'claude-haiku-4-5',
    defaultPrice: { inPerMTok: 1, outPerMTok: 5 },
  },
} as const satisfies Record<ApiChatProviderId, ApiChatProviderInfo>;

/** An estimate for budgeting when the selected model has no local price metadata. */
export const UNLISTED_MODEL_PRICE: TokenPrice = { inPerMTok: 5, outPerMTok: 25 };
export const CHATGPT_PLAN_PRICE: TokenPrice = { inPerMTok: 0, outPerMTok: 0 };
