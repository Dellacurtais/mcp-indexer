import type { ConfigurationSnapshot } from '../../domain/configuration/interfaces/settings.js';
import { managedChanges, publicSettings } from '../../domain/configuration/utils/managed-settings.js';
import type {
  BedrockGateway,
  SettingsActions,
  SettingsRepository,
} from '../ports/interfaces/provider-configuration.js';

export class ManageSettings implements SettingsActions {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly catalogs: Pick<BedrockGateway, 'invalidate'>,
  ) {}

  read(): ConfigurationSnapshot {
    return publicSettings(this.settings.read());
  }

  async save(updates: Record<string, string>): Promise<ConfigurationSnapshot> {
    const saved = await this.settings.update(managedChanges(updates));
    this.catalogs.invalidate();
    return publicSettings(saved);
  }
}
