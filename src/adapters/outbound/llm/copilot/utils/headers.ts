import { COPILOT_EDITOR_HEADERS } from '../constants/oauth.js';

/** Headers the Copilot API requires on every request (exchange, /models, /chat/completions). */
export function copilotHeaders(token: string, scheme: 'bearer' | 'token' = 'bearer'): Record<string, string> {
  return {
    Authorization: scheme === 'token' ? `token ${token}` : `Bearer ${token}`,
    Accept: 'application/json',
    'User-Agent': COPILOT_EDITOR_HEADERS.userAgent,
    'Editor-Version': COPILOT_EDITOR_HEADERS.editorVersion,
    'Editor-Plugin-Version': COPILOT_EDITOR_HEADERS.editorPluginVersion,
    'Copilot-Integration-Id': COPILOT_EDITOR_HEADERS.integrationId,
  };
}
