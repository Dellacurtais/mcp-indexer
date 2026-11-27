import type {
  ChatGptLoginAttempt,
  ChatGptSession,
} from '../../../../application/ports/interfaces/chatgpt-account.js';
import { CHATGPT_PLAN_PRICE } from '../../../../domain/providers/constants/api-providers.js';
import type { ChatGptStatus } from '../../../../domain/providers/interfaces/chatgpt-account.js';
import type { ModelCatalog } from '../../../../domain/providers/interfaces/models.js';
import type { CodexRpc } from './codex-rpc.js';
import { CODEX_CATALOG_LIMIT, CODEX_LOGIN_HOSTS, CODEX_LOGIN_TIMEOUT_MS } from './constants/codex.js';
import type {
  CodexAccountResponse,
  CodexLoginComplete,
  CodexLoginResponse,
  CodexModelList,
} from './interfaces/protocol.js';

export class CodexAccountSession implements ChatGptSession {
  constructor(private readonly rpc: CodexRpc) {}

  async status(): Promise<ChatGptStatus> {
    const { account } = await this.rpc.request<CodexAccountResponse>('account/read', { refreshToken: false });
    if (account?.type === 'chatgpt') return { status: 'connected', plan: account.planType ?? undefined };
    return { status: 'disconnected' };
  }

  async begin(): Promise<ChatGptLoginAttempt> {
    let loginId: string | undefined;
    const event = this.rpc.waitFor<CodexLoginComplete>(
      'account/login/completed',
      (result) => Boolean(result.loginId && (!loginId || result.loginId === loginId)),
      CODEX_LOGIN_TIMEOUT_MS,
    );
    const completion = event.result.then(
      (result) => result.success,
      () => false,
    );
    try {
      const attempt = await this.rpc.request<CodexLoginResponse>('account/login/start', { type: 'chatgpt' });
      loginId = attempt.loginId;
      const url = new URL(attempt.authUrl);
      if (
        attempt.type !== 'chatgpt' ||
        !loginId ||
        url.protocol !== 'https:' ||
        !CODEX_LOGIN_HOSTS.has(url.hostname) ||
        url.username ||
        url.password ||
        url.port
      )
        throw Error('O Codex retornou um endereço de login inválido.');
      return { id: loginId, authorizationUrl: url.href, completion };
    } catch (error) {
      event.cancel();
      throw error;
    }
  }

  async cancel(id: string): Promise<void> {
    await this.rpc.request('account/login/cancel', { loginId: id });
  }

  async logout(): Promise<void> {
    await this.rpc.request('account/logout');
  }

  async models(): Promise<ModelCatalog> {
    const response = await this.rpc.request<CodexModelList>('model/list', {
      limit: CODEX_CATALOG_LIMIT,
      includeHidden: false,
    });
    return {
      models: response.data
        .filter((model) => model.inputModalities?.includes('text') ?? true)
        .map((model) => ({
          id: model.model,
          resolvedId: model.model,
          label: model.displayName,
          provider: 'ChatGPT pelo Codex',
          needsInference: false,
          supportsStream: false,
          price: CHATGPT_PLAN_PRICE,
        })),
    };
  }

  close(): Promise<void> {
    return this.rpc.close();
  }
}
