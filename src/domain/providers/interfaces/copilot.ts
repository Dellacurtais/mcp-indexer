export interface DeviceFlowStart {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export type PollResult =
  | { status: 'pending' }
  | { status: 'slow_down'; interval: number }
  | { status: 'expired' }
  | { status: 'authorized'; access_token: string; scope: string };

export interface CopilotTokenExchange {
  token: string;
  expires_at: number;
  extra: Record<string, unknown>;
}

export interface CopilotCredential {
  access_token: string;
  refresh_token: string | null;
  expires_at: number | null;
  scope: string | null;
  extra: Record<string, unknown>;
}

export interface CopilotAccess {
  token: string;
  baseURL: string;
}

export interface CopilotStatus {
  connected: boolean;
  login: string | null;
}

export type DeviceStart = { error: string } | (Omit<DeviceFlowStart, 'device_code'> & { loginId: string });

export type DeviceStatus =
  | { status: 'pending'; interval?: number }
  | { status: 'connected'; login: string | null }
  | { status: 'expired' | 'unknown' }
  | { status: 'error'; error: string };
