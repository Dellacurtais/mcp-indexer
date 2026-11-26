import type { CopilotAuthorization } from '../../../../application/ports/interfaces/copilot.js';
import { COPILOT_SCOPE, MILLISECONDS_PER_SECOND } from '../../../../domain/providers/constants/copilot.js';
import type {
  CopilotTokenExchange,
  DeviceFlowStart,
  PollResult,
} from '../../../../domain/providers/interfaces/copilot.js';
import {
  ACCESS_TOKEN_URL,
  COPILOT_EDITOR_HEADERS,
  COPILOT_TOKEN_URL,
  DEFAULT_SLOW_DOWN_SECONDS,
  DEVICE_CODE_URL,
  GITHUB_USER_URL,
} from './constants/oauth.js';
import type { CopilotExchangeResponse, GithubPollResponse } from './interfaces/github-responses.js';
import { copilotHeaders } from './utils/headers.js';

export class GithubCopilotAuthorization implements CopilotAuthorization {
  constructor(private readonly http: typeof fetch = fetch) {}

  async start(): Promise<DeviceFlowStart> {
    const device = await this.post<DeviceFlowStart>(DEVICE_CODE_URL, {
      client_id: COPILOT_EDITOR_HEADERS.clientId,
      scope: COPILOT_SCOPE,
    });
    if (!device.device_code || !device.user_code || !device.verification_uri)
      throw new Error('Invalid GitHub device authorization response.');
    return device;
  }

  async poll(deviceCode: string): Promise<PollResult> {
    const response = await this.post<GithubPollResponse>(ACCESS_TOKEN_URL, {
      client_id: COPILOT_EDITOR_HEADERS.clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (response.error === 'authorization_pending') return { status: 'pending' };
    if (response.error === 'slow_down')
      return { status: 'slow_down', interval: response.interval ?? DEFAULT_SLOW_DOWN_SECONDS };
    if (response.error === 'expired_token' || response.error === 'access_denied')
      return { status: 'expired' };
    if (response.access_token)
      return { status: 'authorized', access_token: response.access_token, scope: response.scope ?? '' };
    throw new Error('Unexpected GitHub device authorization response.');
  }

  async exchange(githubToken: string): Promise<CopilotTokenExchange> {
    const response = await this.http(COPILOT_TOKEN_URL, { headers: copilotHeaders(githubToken, 'token') });
    if (!response.ok)
      throw new Error(
        'Copilot token exchange failed: HTTP ' +
          response.status +
          '. Check the GitHub account and its Copilot subscription.',
      );
    const data: CopilotExchangeResponse = await response.json();
    if (!data.token || !Number.isFinite(data.expires_at))
      throw new Error('Invalid Copilot token exchange response.');
    return {
      token: data.token,
      expires_at: data.expires_at * MILLISECONDS_PER_SECOND,
      extra: { refresh_in: data.refresh_in, endpoints: data.endpoints },
    };
  }

  async loginName(githubToken: string): Promise<string | null> {
    try {
      const response = await this.http(GITHUB_USER_URL, {
        headers: {
          Authorization: 'token ' + githubToken,
          Accept: 'application/json',
          'User-Agent': 'code-context',
        },
      });
      if (!response.ok) return null;
      const data = await response.json();
      return typeof data.login === 'string' ? data.login : null;
    } catch {
      return null;
    }
  }

  private async post<T>(url: string, body: Record<string, string>): Promise<T> {
    const response = await this.http(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': COPILOT_EDITOR_HEADERS.userAgent,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('GitHub device authorization failed: HTTP ' + response.status);
    return response.json() as Promise<T>;
  }
}
