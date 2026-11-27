export const CONFIG_API = '/api/config';
export const AWS_TEST_API = '/api/config/test-aws';
export const BEDROCK_MODELS_API = '/api/models';
export const COPILOT_API = '/api/copilot';
export const DEFAULT_POLL_SECONDS = 5;
export const CHATGPT_API = '/api/chatgpt';
export const CHATGPT_POLL_MS = 1500;
export const API_CATALOG_ROOT = '/api/providers/';
export const API_CREDENTIAL_FIELDS = [
  { provider: 'openrouter', key: 'OPENROUTER_API_KEY' },
  { provider: 'openai', key: 'OPENAI_API_KEY' },
  { provider: 'anthropic', key: 'ANTHROPIC_API_KEY' },
] as const;
export const API_PROVIDER_IDS = new Set<string>(API_CREDENTIAL_FIELDS.map(({ provider }) => provider));
export const CUSTOM_MODEL_PROVIDERS = new Set([...API_PROVIDER_IDS, 'chatgpt']);
export const PROVIDER_MODEL_PLACEHOLDERS: Record<string, string> = {
  openrouter: 'Padrão · openai/gpt-4.1-mini',
  openai: 'Padrão · gpt-4.1-mini',
  anthropic: 'Padrão · claude-haiku-4-5',
  chatgpt: 'Modelo padrão do Codex',
};
