import { API_CHAT_PROVIDERS } from '../../../../domain/providers/constants/api-providers.js';
import type { ApiChatProviderId } from '../../../../domain/providers/interfaces/chat-providers.js';
import {
  ANTHROPIC_API_VERSION,
  API_BASE_URLS,
  CHAT_REQUEST_TIMEOUT_MS,
  MODEL_LIST_TIMEOUT_MS,
} from './constants/endpoints.js';

export class ProviderApiTransport {
  constructor(
    readonly kind: ApiChatProviderId,
    private readonly environment: NodeJS.ProcessEnv = process.env,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async request<T>(path: string, body?: object): Promise<T> {
    const { label, keyEnv } = API_CHAT_PROVIDERS[this.kind];
    const key = this.environment[keyEnv]?.trim();
    if (!key) throw Error('Configure ' + keyEnv + ' em Configuração ou no ambiente.');
    const auth: Record<string, string> =
      this.kind === 'anthropic'
        ? { 'x-api-key': key, 'anthropic-version': ANTHROPIC_API_VERSION }
        : { Authorization: 'Bearer ' + key };
    let response: Response;
    try {
      response = await this.fetcher(API_BASE_URLS[this.kind] + path, {
        headers: { ...auth, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(body ? CHAT_REQUEST_TIMEOUT_MS : MODEL_LIST_TIMEOUT_MS),
      });
    } catch (error) {
      const timeout = error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name);
      throw Error(label + (timeout ? ' excedeu o tempo de resposta.' : ' está indisponível.'));
    }
    if (!response.ok) {
      const hint =
        response.status === 401 || response.status === 403
          ? '. Verifique a chave e a permissão do modelo.'
          : response.status === 429
            ? '. Limite de requisições ou de saldo.'
            : '.';
      throw Error(label + ' retornou HTTP ' + response.status + hint);
    }
    return response.json().catch(() => {
      throw Error(label + ' devolveu uma resposta inválida.');
    }) as Promise<T>;
  }
}
