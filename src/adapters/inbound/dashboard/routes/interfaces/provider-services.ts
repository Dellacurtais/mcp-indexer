import type {
  CopilotAccountActions,
  CopilotDeviceFlow,
} from '../../../../../application/ports/interfaces/copilot.js';
import type {
  BedrockDiagnostics,
  SettingsActions,
} from '../../../../../application/ports/interfaces/provider-configuration.js';

export interface DashboardProviders {
  settings: SettingsActions;
  bedrock: BedrockDiagnostics;
  login: CopilotDeviceFlow;
  account: CopilotAccountActions;
}
