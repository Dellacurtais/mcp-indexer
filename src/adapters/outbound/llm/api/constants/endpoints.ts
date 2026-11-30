import { OPENROUTER_BASE_URL } from '../../../../../domain/retrieval/constants/openrouter.js';
import { OPENAI_BASE_URL } from '../../../../../domain/retrieval/constants/openai.js';
import type { ApiChatProviderId } from '../../../../../domain/providers/interfaces/chat-providers.js';

export const API_BASE_URLS: Readonly<Record<ApiChatProviderId, string>> = {
  openrouter: OPENROUTER_BASE_URL,
  openai: OPENAI_BASE_URL,
  anthropic: 'https://api.anthropic.com/v1',
};
export const ANTHROPIC_API_VERSION = '2023-06-01';
export const MODEL_LIST_TIMEOUT_MS = 15_000;
export const CHAT_REQUEST_TIMEOUT_MS = 90_000;
export const DEFAULT_ANTHROPIC_MAX_TOKENS = 4096;
export const ANTHROPIC_CATALOG_PAGES = 8;
export const ANTHROPIC_PAGE_SIZE = 100;
export const TOKENS_PER_MILLION = 1_000_000;
export const OPENROUTER_KEY_STATUS = '/key';
