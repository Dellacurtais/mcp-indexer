import type { SettingsRepository } from '../../../application/ports/interfaces/provider-configuration.js';
import type { ConfigurationSnapshot } from '../../../domain/configuration/interfaces/settings.js';
import { RUNTIME_CREDENTIAL_KEYS } from './constants/dotenv.js';

/** Keep the dashboard runtime and subprocesses in sync with the managed credentials. */
export class RuntimeEnvironmentSettings implements SettingsRepository {
  constructor(
    private readonly file: SettingsRepository,
    private readonly inherited: Readonly<Record<string, string>>,
    private readonly environment: NodeJS.ProcessEnv,
  ) {}

  read(): ConfigurationSnapshot {
    const snapshot = this.file.read();
    for (const key of RUNTIME_CREDENTIAL_KEYS) {
      if (Object.hasOwn(this.inherited, key)) continue;
      const value = snapshot.values[key];
      if (value === undefined) delete this.environment[key];
      else this.environment[key] = value;
    }
    return snapshot;
  }

  async update(changes: Record<string, string>): Promise<ConfigurationSnapshot> {
    await this.file.update(changes);
    return this.read();
  }
}
