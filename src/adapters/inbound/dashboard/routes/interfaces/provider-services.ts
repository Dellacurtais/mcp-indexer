import type {
  CopilotAccountActions,
  CopilotDeviceFlow,
} from '../../../../../application/ports/interfaces/copilot.js';
import type {
  BedrockDiagnostics,
  SettingsActions,
} from '../../../../../application/ports/interfaces/provider-configuration.js';

import type { ChatGptAccountActions } from '../../../../../application/ports/interfaces/chatgpt-account.js';
import type { ProviderCatalog } from '../../../../../application/ports/interfaces/provider-catalog.js';

export interface DashboardProviders {
  catalog: ProviderCatalog;
  chatgpt: ChatGptAccountActions;
  settings: SettingsActions;
  bedrock: BedrockDiagnostics;
  login: CopilotDeviceFlow;
  account: CopilotAccountActions;
}
