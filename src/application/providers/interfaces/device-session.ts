import type { DeviceStatus, PollResult } from '../../../domain/providers/interfaces/copilot.js';

export interface DeviceSession {
  code: string;
  expiresAt: number;
  authorization?: Extract<PollResult, { status: 'authorized' }>;
  inFlight?: Promise<DeviceStatus>;
}
