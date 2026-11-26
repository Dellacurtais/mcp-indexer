import type { ModelOption } from '../../../interfaces/models-discovery.js';

export interface ModelCatalog {
  models: ModelOption[];
  region?: string;
  error?: string;
  hint?: string;
}

export interface ModelChoice {
  id: string;
  inference: boolean;
}

export interface CopilotStatus {
  connected: boolean;
  login?: string | null;
}

export type DeviceStart =
  | { error: string }
  | {
      loginId: string;
      user_code: string;
      verification_uri: string;
      interval?: number;
    };

export type DeviceStatus =
  | { status: 'pending'; interval?: number }
  | { status: 'connected'; login?: string | null }
  | { status: 'expired' | 'unknown' }
  | { status: 'error'; error: string };

export type AwsTestResult =
  | { ok: true; stage: string; modelsFound?: number; modelId?: string }
  | { ok: false; stage: string; error: string };
