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
  endpoints?: Record<string, string>;
  extra: Record<string, unknown>;
}
