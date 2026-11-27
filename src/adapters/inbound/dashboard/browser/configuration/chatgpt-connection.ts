import type { ChatGptStatus } from '../../routes/interfaces/configuration.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import { bindAction, byId, errorMessage, feedback } from '../utils/dom.js';
import { CHATGPT_API, CHATGPT_POLL_MS } from './constants/providers.js';

export class ChatGptConnection {
  private readonly state = byId('chatgpt-state');
  private readonly signIn = byId<HTMLButtonElement>('btn-chatgpt-connect');
  private readonly signOut = byId<HTMLButtonElement>('btn-chatgpt-disconnect');
  private readonly pending = byId('chatgpt-pending');
  private readonly link = byId<HTMLAnchorElement>('chatgpt-auth-url');
  private nextPoll?: ReturnType<typeof setTimeout>;
  private revision = 0;
  connected = false;

  constructor(
    private readonly http: DashboardClient,
    private readonly onChanged: () => void,
  ) {
    this.bind(this.signIn, '/login/start');
    this.bind(this.signOut, '/logout');
    this.bind(byId('btn-chatgpt-cancel'), '/login/cancel');
  }

  async refresh(): Promise<void> {
    await this.update(() => this.http.get<ChatGptStatus>(CHATGPT_API + '/status'));
  }

  private bind(target: HTMLButtonElement, path: string): void {
    bindAction(
      target,
      () => this.update(() => this.http.post<ChatGptStatus>(CHATGPT_API + path)),
      (error) => feedback(this.state, errorMessage(error), 'error'),
    );
  }

  private async update(load: () => Promise<ChatGptStatus>): Promise<void> {
    const revision = ++this.revision;
    clearTimeout(this.nextPoll);
    const status = await load().catch(
      (error): ChatGptStatus => ({ status: 'unavailable', message: errorMessage(error) }),
    );
    if (revision !== this.revision) return;
    const wasConnected = this.connected;
    this.connected = status.status === 'connected';
    this.signIn.classList.toggle('hidden', this.connected || status.status === 'pending');
    this.signOut.classList.toggle('hidden', !this.connected);
    this.pending.classList.toggle('hidden', status.status !== 'pending');
    if (status.status === 'connected') {
      feedback(this.state, status.plan ? 'Conectado · ' + status.plan : 'Conectado', 'success');
    } else if (status.status === 'pending') {
      this.link.href = status.authorizationUrl;
      feedback(this.state, 'Aguardando autorização no navegador.');
      this.nextPoll = setTimeout(() => void this.refresh(), CHATGPT_POLL_MS);
    } else {
      this.link.removeAttribute('href');
      feedback(this.state, status.message ?? 'Conta desconectada.', status.message ? 'error' : undefined);
    }
    if (wasConnected !== this.connected) this.onChanged();
  }
}
