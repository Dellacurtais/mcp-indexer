import type { ProviderStore } from '../../sqlite/provider-store.js';
import {
  ACCESS_TOKEN_URL,
  COPILOT_EDITOR_HEADERS,
  COPILOT_TOKEN_URL,
  DEVICE_CODE_URL,
} from './constants/oauth.js';
import type { CopilotTokenExchange, DeviceFlowStart, PollResult } from './interfaces/oauth.js';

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

/** Kick off the device flow. Returns the code the user types at verification_uri. */
export async function startDeviceFlow(): Promise<DeviceFlowStart> {
  const r = await fetch(DEVICE_CODE_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': COPILOT_EDITOR_HEADERS.userAgent,
    },
    body: JSON.stringify({ client_id: COPILOT_EDITOR_HEADERS.clientId, scope: 'read:user' }),
  });
  if (!r.ok) throw new Error(`GitHub device code request failed: HTTP ${r.status} ${await r.text()}`);
  return (await r.json()) as DeviceFlowStart;
}

/** One-shot poll of the device flow. */
export async function pollDeviceFlow(deviceCode: string): Promise<PollResult> {
  const r = await fetch(ACCESS_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': COPILOT_EDITOR_HEADERS.userAgent,
    },
    body: JSON.stringify({
      client_id: COPILOT_EDITOR_HEADERS.clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
  });
  if (!r.ok) throw new Error(`GitHub poll failed: HTTP ${r.status} ${await r.text()}`);
  const data = (await r.json()) as {
    error?: string;
    interval?: number;
    access_token?: string;
    scope?: string;
  };
  if (data.error === 'authorization_pending') return { status: 'pending' };
  if (data.error === 'slow_down') return { status: 'slow_down', interval: data.interval ?? 10 };
  if (data.error === 'expired_token' || data.error === 'access_denied') return { status: 'expired' };
  if (data.access_token)
    return { status: 'authorized', access_token: data.access_token, scope: data.scope ?? '' };
  throw new Error(`Unexpected GitHub poll response: ${JSON.stringify(data)}`);
}

/** Exchange a long-lived GitHub PAT for a short-lived Copilot API token. */
export async function exchangeForCopilotToken(githubToken: string): Promise<CopilotTokenExchange> {
  const r = await fetch(COPILOT_TOKEN_URL, { headers: copilotHeaders(githubToken, 'token') });
  if (!r.ok) {
    throw new Error(
      `Copilot token exchange failed: HTTP ${r.status} ${await r.text()}. ` +
        `Common causes: the GitHub account has no Copilot subscription, or the token is invalid.`,
    );
  }
  const data = (await r.json()) as {
    token: string;
    expires_at: number;
    refresh_in?: number;
    endpoints?: Record<string, string>;
  };
  return {
    token: data.token,
    expires_at: data.expires_at * 1000, // GitHub gives seconds; normalize to ms
    endpoints: data.endpoints,
    extra: { refresh_in: data.refresh_in, endpoints: data.endpoints },
  };
}

/** Preferred Copilot API base URL the server published at exchange time. */
export function getStoredCopilotEndpoints(store: ProviderStore, providerId: string): string | undefined {
  const tok = store.getOAuth(providerId);
  const extra = (tok?.extra ?? {}) as { endpoints?: { api?: string } };
  return extra.endpoints?.api;
}

/**
 * Ensure the stored Copilot token is fresh (re-exchange the PAT when within 60s
 * of expiry or absent). Returns a valid token, or null when the provider has no
 * stored credentials (caller should start the device flow).
 */
export async function refreshIfExpired(store: ProviderStore, providerId: string): Promise<string | null> {
  const tok = store.getOAuth(providerId);
  if (!tok || !tok.refresh_token) return null;
  const now = Date.now();
  if (tok.expires_at && tok.expires_at - now > 60_000) return tok.access_token;
  const fresh = await exchangeForCopilotToken(tok.refresh_token);
  store.setOAuth({
    provider_id: providerId,
    access_token: fresh.token,
    refresh_token: tok.refresh_token, // preserve the GitHub PAT
    expires_at: fresh.expires_at,
    scope: tok.scope,
    extra: { ...tok.extra, ...fresh.extra },
  });
  return fresh.token;
}
export type { CopilotTokenExchange, DeviceFlowStart, PollResult } from './interfaces/oauth.js';
