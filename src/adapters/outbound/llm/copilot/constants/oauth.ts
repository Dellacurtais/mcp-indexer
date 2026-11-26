export const COPILOT_EDITOR_HEADERS = {
  clientId: process.env.CODE_CONTEXT_COPILOT_CLIENT_ID ?? '01ab8ac9400c4e429b23',
  integrationId: process.env.CODE_CONTEXT_COPILOT_INTEGRATION_ID ?? 'vscode-chat',
  userAgent: 'GitHubCopilotChat/0.26.7',
  editorVersion: process.env.CODE_CONTEXT_COPILOT_EDITOR_VERSION ?? 'vscode/1.95.0',
  editorPluginVersion: 'copilot-chat/0.26.7',
};

export const DEVICE_CODE_URL = 'https://github.com/login/device/code';

export const GITHUB_USER_URL = 'https://api.github.com/user';
export const DEFAULT_SLOW_DOWN_SECONDS = 10;

export const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';

export const COPILOT_TOKEN_URL = 'https://api.github.com/copilot_internal/v2/token';
