import type {
  CopilotAccess,
  CopilotCredential,
  CopilotStatus,
  CopilotTokenExchange,
  DeviceFlowStart,
  DeviceStart,
  DeviceStatus,
  PollResult,
} from '../../../domain/providers/interfaces/copilot.js';
import type { ModelCatalog, ModelOption } from '../../../domain/providers/interfaces/models.js';

export interface CopilotDeviceFlow {
  start(): Promise<DeviceStart>;
  poll(loginId: string): Promise<DeviceStatus>;
}

export interface CopilotAccountActions {
  status(): CopilotStatus;
  logout(): { connected: false };
  models(): Promise<ModelCatalog>;
}

export interface CopilotAuthorization {
  start(): Promise<DeviceFlowStart>;
  poll(deviceCode: string): Promise<PollResult>;
  exchange(githubToken: string): Promise<CopilotTokenExchange>;
  loginName(githubToken: string): Promise<string | null>;
}

export interface CopilotAccountRepository {
  status(): CopilotStatus;
  credential(): CopilotCredential | null;
  connect(credential: CopilotCredential, login: string | null): void;
  replace(expected: CopilotCredential, updated: CopilotCredential): boolean;
  disconnect(): void;
}

export interface CopilotAccessProvider {
  current(): Promise<CopilotAccess | null>;
}

export interface CopilotModelDirectory {
  list(access: CopilotAccess): Promise<ModelOption[]>;
}
