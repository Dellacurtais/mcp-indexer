import type { CopilotStatus } from '../../domain/providers/interfaces/copilot.js';
import type { ModelCatalog } from '../../domain/providers/interfaces/models.js';
import type {
  CopilotAccessProvider,
  CopilotAccountActions,
  CopilotAccountRepository,
  CopilotModelDirectory,
} from '../ports/interfaces/copilot.js';
import { errorMessage } from './utils/error-message.js';

export class ManageCopilotAccount implements CopilotAccountActions {
  constructor(
    private readonly accounts: CopilotAccountRepository,
    private readonly tokens: CopilotAccessProvider,
    private readonly directory: CopilotModelDirectory,
    private readonly cancelLogins: () => void,
  ) {}

  status(): CopilotStatus {
    return this.accounts.status();
  }

  logout(): { connected: false } {
    this.accounts.disconnect();
    this.cancelLogins();
    return { connected: false };
  }

  async models(): Promise<ModelCatalog> {
    try {
      const access = await this.tokens.current();
      if (!access)
        return this.accounts.status().connected ? { models: [] } : { models: [], error: 'not connected' };
      return { models: await this.directory.list(access) };
    } catch (error) {
      return { models: [], error: errorMessage(error) };
    }
  }
}
