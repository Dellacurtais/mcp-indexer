export const CODEX_HOME_DIRECTORY = 'chatgpt-codex';
export const CODEX_WORKSPACE_DIRECTORY = 'chatgpt-workspace';
export const CODEX_BINARY_ENV = 'CODE_CONTEXT_CODEX_BINARY';
export const CODEX_RPC_TIMEOUT_MS = 15_000;
export const CODEX_LOGIN_TIMEOUT_MS = 480_000;
export const CODEX_TURN_TIMEOUT_MS = 100_000;
export const CODEX_CATALOG_LIMIT = 100;
export const CODEX_CONFIG_OVERRIDES = [
  'forced_login_method="chatgpt"',
  'cli_auth_credentials_store="file"',
  'history.persistence="none"',
  'web_search="disabled"',
  'agents.enabled=false',
  'features.shell_tool=false',
  'features.apps=false',
  'features.plugins=false',
  'features.memories=false',
  'features.request_permissions_tool=false',
  'features.goals=false',
  'skills.bundled.enabled=false',
];
export const CODEX_CLIENT = { name: 'code_context', title: 'code-context', version: '0.1.0' };
export const CODEX_LOGIN_HOSTS = new Set(['auth.openai.com', 'chatgpt.com']);
export const CODEX_ENV_KEYS = [
  'PATH',
  'PATHEXT',
  'COMSPEC',
  'SystemRoot',
  'WINDIR',
  'APPDATA',
  'LOCALAPPDATA',
  'USERPROFILE',
  'HOME',
  'TMPDIR',
  'TMP',
  'TEMP',
  'LANG',
  'LC_ALL',
  'SHELL',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
];
