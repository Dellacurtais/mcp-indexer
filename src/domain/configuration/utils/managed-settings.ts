import { MANAGED_KEYS, MASKED_SETTING, SECRET_KEYS } from '../constants/settings.js';
import type { ConfigurationSnapshot } from '../interfaces/settings.js';

export function publicSettings({ path, values }: ConfigurationSnapshot): ConfigurationSnapshot {
  const visible: Record<string, string> = {};
  for (const key of MANAGED_KEYS) {
    if (values[key] !== undefined)
      visible[key] = SECRET_KEYS.has(key) && values[key] ? MASKED_SETTING : values[key];
  }
  return { path, values: visible };
}

export function managedChanges(updates: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(updates).filter(
      ([key, value]) => MANAGED_KEYS.has(key) && !(SECRET_KEYS.has(key) && value === MASKED_SETTING),
    ),
  );
}
