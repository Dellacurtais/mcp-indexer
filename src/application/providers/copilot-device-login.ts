import {
  COPILOT_SCOPE,
  DEFAULT_DEVICE_LIFETIME_SECONDS,
  DEFAULT_POLL_SECONDS,
  MILLISECONDS_PER_SECOND,
} from '../../domain/providers/constants/copilot.js';
import type { DeviceStart, DeviceStatus } from '../../domain/providers/interfaces/copilot.js';
import type {
  CopilotAccountRepository,
  CopilotAuthorization,
  CopilotDeviceFlow,
} from '../ports/interfaces/copilot.js';
import type { DeviceSession } from './interfaces/device-session.js';
import { errorMessage } from './utils/error-message.js';

export class CopilotDeviceLogin implements CopilotDeviceFlow {
  private readonly sessions = new Map<string, DeviceSession>();
  private epoch = 0;

  constructor(
    private readonly github: CopilotAuthorization,
    private readonly accounts: CopilotAccountRepository,
    private readonly createId: () => string,
    private readonly now: () => number = Date.now,
  ) {}

  async start(): Promise<DeviceStart> {
    const epoch = this.epoch;
    try {
      const device = await this.github.start();
      if (epoch !== this.epoch) return { error: 'Login cancelled' };
      const now = this.now();
      for (const [id, session] of this.sessions) if (session.expiresAt <= now) this.sessions.delete(id);
      const loginId = this.createId();
      const expires_in = device.expires_in ?? DEFAULT_DEVICE_LIFETIME_SECONDS;
      this.sessions.set(loginId, {
        code: device.device_code,
        expiresAt: now + expires_in * MILLISECONDS_PER_SECOND,
      });
      return {
        loginId,
        user_code: device.user_code,
        verification_uri: device.verification_uri,
        interval: device.interval ?? DEFAULT_POLL_SECONDS,
        expires_in,
      };
    } catch (error) {
      return { error: errorMessage(error) };
    }
  }

  async poll(id: string): Promise<DeviceStatus> {
    const session = this.sessions.get(id);
    if (!session) return { status: 'unknown' };
    if (session.expiresAt <= this.now()) {
      this.sessions.delete(id);
      return { status: 'expired' };
    }
    // Multiple tabs can poll the same code while GitHub is still replying.
    session.inFlight ??= this.advance(id, session)
      .catch(
        (error): DeviceStatus => ({
          status: 'error',
          error: errorMessage(error),
        }),
      )
      .finally(() => {
        session.inFlight = undefined;
      });
    return session.inFlight;
  }

  cancelAll(): void {
    this.epoch++;
    this.sessions.clear();
  }

  private async advance(id: string, session: DeviceSession): Promise<DeviceStatus> {
    const result = session.authorization ?? (await this.github.poll(session.code));
    if (this.sessions.get(id) !== session) return { status: 'unknown' };
    if (result.status === 'expired') {
      this.sessions.delete(id);
      return result;
    }
    if (result.status === 'pending') return result;
    if (result.status === 'slow_down') return { status: 'pending', interval: result.interval };

    // A successfully redeemed device code cannot be redeemed again after an exchange/storage error.
    session.authorization = result;
    const fresh = await this.github.exchange(result.access_token);
    if (this.sessions.get(id) !== session) return { status: 'unknown' };
    const login = await this.github.loginName(result.access_token);
    if (this.sessions.get(id) !== session) return { status: 'unknown' };
    if (session.expiresAt <= this.now()) {
      this.sessions.delete(id);
      return { status: 'expired' };
    }
    this.accounts.connect(
      {
        access_token: fresh.token,
        refresh_token: result.access_token,
        expires_at: fresh.expires_at,
        scope: result.scope || COPILOT_SCOPE,
        extra: { ...fresh.extra, login },
      },
      login,
    );
    this.sessions.delete(id);
    return { status: 'connected', login };
  }
}
