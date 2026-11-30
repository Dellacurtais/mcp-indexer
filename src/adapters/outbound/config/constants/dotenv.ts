import { API_CREDENTIAL_KEYS } from '../../../../domain/configuration/constants/settings.js';

export const ENV_ENTRY =
  /^([ \t]*(?:export[ \t]+)?)([\w.-]+)(?:[ \t]*=[ \t]*|:[ \t]+)('(?:\\'|[^'])*'|"(?:\\"|[^"])*"|`(?:\\`|[^`])*`|[^#\r\n]*)([ \t]*(?:#[^\r\n]*)?)(\r?\n|$)/gm;
export const ENV_QUOTES = ["'", '"', '`'];
export const SETTINGS_LOCK = {
  realpath: false,
  stale: 5000,
  retries: { retries: 14, minTimeout: 20, maxTimeout: 600 },
};
export const RUNTIME_CREDENTIAL_KEYS = [
  ...API_CREDENTIAL_KEYS,
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
] as const;
export const PRIVATE_FILE_MODE = 0o600;
