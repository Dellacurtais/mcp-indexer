import type { DashboardClient } from '../http/dashboard-client.js';
import { DashboardHttpError } from '../http/dashboard-http-error.js';
import { bindAction, byId, errorMessage, feedback } from '../utils/dom.js';
import { MILLISECONDS_PER_SECOND } from '../constants/time.js';
import { COPILOT_API, DEFAULT_POLL_SECONDS } from './constants/providers.js';
import type { CopilotStatus, DeviceStart, DeviceStatus } from '../../routes/interfaces/copilot.js';

export class CopilotConnection {
  connected = false;
  private timer?: number;
  private attempt = 0;
  private statusRevision = 0;
  private readonly pollMessage = byId('copilot-poll');
  private readonly state = byId('copilot-state');
  private readonly device = byId('copilot-device');
  private readonly connect = byId<HTMLButtonElement>('btn-copilot-connect');
  private readonly disconnect = byId<HTMLButtonElement>('btn-copilot-disconnect');

  constructor(
    private readonly http: DashboardClient,
    private readonly onChange: () => void,
  ) {
    bindAction(
      this.connect,
      () => this.login(),
      (e) => feedback(this.pollMessage, errorMessage(e), 'error'),
    );
    bindAction(
      this.disconnect,
      () => this.logout(),
      (e) => feedback(this.state, errorMessage(e), 'error'),
    );
    window.addEventListener('pagehide', (event) => {
      if (!event.persisted) this.stopPolling();
    });
  }

  async refresh(): Promise<void> {
    const revision = ++this.statusRevision;
    try {
      const status = await this.http.get<CopilotStatus>(COPILOT_API + '/status');
      if (revision !== this.statusRevision) return;
      this.connected = status.connected;
      const name = status.login ? ' como ' + status.login : '';
      feedback(
        this.state,
        status.connected ? '✔ Conectado' + name : 'Não conectado',
        status.connected ? 'success' : undefined,
      );
      this.connect.classList.toggle('hidden', status.connected);
      this.disconnect.classList.toggle('hidden', !status.connected);
    } catch (error) {
      if (revision === this.statusRevision)
        feedback(this.state, 'Status indisponível: ' + errorMessage(error), 'error');
    }
  }

  private stopPolling(): void {
    this.attempt++;
    window.clearTimeout(this.timer);
  }

  private async login(): Promise<void> {
    this.stopPolling();
    const attempt = this.attempt;
    this.device.classList.remove('hidden');
    const link = byId<HTMLAnchorElement>('copilot-uri');
    link.removeAttribute('href');
    link.textContent = '';
    byId('copilot-code').textContent = '';
    feedback(this.pollMessage, 'iniciando…');
    const result = await this.http.post<DeviceStart>(COPILOT_API + '/login/start');
    if (attempt !== this.attempt) return;
    if ('error' in result) throw new Error(result.error);
    const uri = new URL(result.verification_uri);
    if (uri.protocol !== 'https:') throw new Error('URL de ativação inválida.');
    byId('copilot-code').textContent = result.user_code;
    link.href = uri.href;
    link.textContent = result.verification_uri;
    feedback(this.pollMessage, 'aguardando autorização…');
    this.schedule(attempt, result.loginId, result.interval || DEFAULT_POLL_SECONDS);
  }

  private schedule(attempt: number, loginId: string, seconds: number): void {
    this.timer = window.setTimeout(
      () => void this.poll(attempt, loginId, seconds),
      seconds * MILLISECONDS_PER_SECOND,
    );
  }

  private async poll(attempt: number, loginId: string, seconds: number): Promise<void> {
    if (attempt !== this.attempt) return;
    let status: DeviceStatus;
    try {
      status = await this.http.get<DeviceStatus>(
        COPILOT_API + '/login/status?' + new URLSearchParams({ loginId }),
      );
    } catch (error) {
      if (attempt !== this.attempt) return;
      if (error instanceof DashboardHttpError && error.status === 404) status = { status: 'unknown' };
      else {
        this.schedule(attempt, loginId, seconds);
        return;
      }
    }
    if (attempt !== this.attempt) return;
    if (status.status === 'pending') {
      this.schedule(attempt, loginId, status.interval || seconds);
    } else if (status.status === 'connected') {
      this.device.classList.add('hidden');
      await this.refresh();
      this.onChange();
    } else {
      feedback(
        this.pollMessage,
        status.status === 'error' ? status.error : 'Código expirou — tente novamente.',
        'error',
      );
    }
  }

  private async logout(): Promise<void> {
    this.stopPolling();
    await this.http.post(COPILOT_API + '/logout');
    this.device.classList.add('hidden');
    await this.refresh();
    this.onChange();
  }
}
