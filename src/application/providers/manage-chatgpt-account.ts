import type { ChatGptStatus } from '../../domain/providers/interfaces/chatgpt-account.js';
import type { ModelCatalog } from '../../domain/providers/interfaces/models.js';
import type { ChatGptAccountActions, ChatGptSession } from '../ports/interfaces/chatgpt-account.js';
import type { PendingChatGptLogin } from './interfaces/chatgpt-login.js';
import { errorMessage } from './utils/error-message.js';

export class ManageChatGptAccount implements ChatGptAccountActions {
  private pending?: PendingChatGptLogin;
  private queue = Promise.resolve();
  private failure?: string;
  private closed = false;

  constructor(private readonly connect: () => Promise<ChatGptSession>) {}

  status(): Promise<ChatGptStatus> {
    return this.serial(async () => {
      if (this.pending) return { status: 'pending', authorizationUrl: this.pending.attempt.authorizationUrl };
      return this.withSession(async (session) => {
        const current = await session.status();
        return current.status === 'disconnected' ? { ...current, message: this.failure } : current;
      });
    });
  }

  start(): Promise<ChatGptStatus> {
    return this.serial(async () => {
      if (this.pending) return { status: 'pending', authorizationUrl: this.pending.attempt.authorizationUrl };
      return this.withSession(async (session) => {
        const account = await session.status();
        if (account.status === 'connected') return account;
        const attempt = await session.begin();
        const pending = { session, attempt };
        this.pending = pending;
        this.failure = undefined;
        void attempt.completion.then(
          (success) => this.finished(pending, success),
          () => this.finished(pending, false),
        );
        return { status: 'pending', authorizationUrl: attempt.authorizationUrl };
      });
    });
  }

  cancel(): Promise<ChatGptStatus> {
    return this.serial(async () => {
      await this.cancelPending();
      return { status: 'disconnected' };
    });
  }

  logout(): Promise<ChatGptStatus> {
    return this.serial(async () => {
      await this.cancelPending();
      return this.withSession(async (session) => {
        await session.logout();
        return { status: 'disconnected' };
      });
    });
  }

  async models(): Promise<ModelCatalog> {
    let session: ChatGptSession | undefined;
    try {
      session = await this.connect();
      if ((await session.status()).status !== 'connected')
        return { models: [], error: 'Conecte sua conta ChatGPT.' };
      return await session.models();
    } catch (error) {
      return { models: [], error: errorMessage(error) };
    } finally {
      await session?.close();
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.queue;
    const pending = this.pending;
    this.pending = undefined;
    await pending?.session.close();
  }

  private serial(operation: () => Promise<ChatGptStatus>): Promise<ChatGptStatus> {
    const result = this.queue
      .then(() => (this.closed ? ({ status: 'disconnected' } as const) : operation()))
      .catch((error) => ({ status: 'unavailable', message: errorMessage(error) }) as const);
    this.queue = result.then(() => {});
    return result;
  }

  private async withSession(
    action: (session: ChatGptSession) => Promise<ChatGptStatus>,
  ): Promise<ChatGptStatus> {
    const session = await this.connect();
    try {
      return await action(session);
    } finally {
      if (this.closed || this.pending?.session !== session) await session.close();
    }
  }

  private async finished(pending: PendingChatGptLogin, success: boolean): Promise<void> {
    if (this.pending !== pending) return;
    this.pending = undefined;
    this.failure = success ? undefined : 'O login não foi concluído. Tente conectar novamente.';
    await pending.session.close();
  }

  private async cancelPending(): Promise<void> {
    const pending = this.pending;
    this.pending = undefined;
    this.failure = undefined;
    if (pending) {
      try {
        await pending.session.cancel(pending.attempt.id);
      } finally {
        await pending.session.close();
      }
    }
  }
}
