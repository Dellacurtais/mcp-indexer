import { ANTHROPIC_KEY_ENV, OPENAI_KEY_ENV } from '../../providers/constants/api-providers.js';
import { OPENROUTER_KEY_ENV } from '../../retrieval/constants/openrouter.js';

export const API_CREDENTIAL_KEYS = [OPENROUTER_KEY_ENV, OPENAI_KEY_ENV, ANTHROPIC_KEY_ENV] as const;

/** Keys the dashboard manages. Anything else in the file is preserved untouched. */
export const MANAGED_KEYS = new Set([
  'CODE_CONTEXT_ANALYSIS',
  'CODE_CONTEXT_ANALYSIS_MODEL',
  'CODE_CONTEXT_ANALYSIS_INFERENCE',
  'CODE_CONTEXT_EXPLORER_PROVIDER',
  'CODE_CONTEXT_EXPLORER_MODEL',
  'CODE_CONTEXT_EXPLORER_INFERENCE',
  'MCP_EXEC',
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'MCP_INDEX_BUDGET',
  ...API_CREDENTIAL_KEYS,
]);

/** Keys whose value must never be echoed back to the browser. */
export const SECRET_KEYS = new Set(['AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', ...API_CREDENTIAL_KEYS]);

export const MASKED_SETTING = '<set>';
