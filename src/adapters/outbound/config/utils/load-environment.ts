import { config } from 'dotenv';
import { join, resolve } from 'node:path';
import { MANAGED_KEYS } from '../../../../domain/configuration/constants/settings.js';
import { mcpDataDir } from './data-directory.js';

/** Keep shell and project overrides separate from values loaded from the managed file. */
export function loadEnvironment(): Record<string, string> {
  const cwdFile = resolve('.env');
  if (cwdFile !== join(mcpDataDir(), '.env')) config({ quiet: true, path: cwdFile });
  const inherited: Record<string, string> = {};
  for (const key of MANAGED_KEYS) {
    const value = process.env[key];
    if (value) inherited[key] = value;
  }
  config({ quiet: true, path: join(mcpDataDir(), '.env') });
  return inherited;
}
