import { mcpDataDir } from '../adapters/outbound/config/utils/data-directory.js';
import { CodexAccountSession } from '../adapters/outbound/llm/codex/codex-account-session.js';
import { CodexChatProvider } from '../adapters/outbound/llm/codex/codex-chat-provider.js';
import { CodexProcess } from '../adapters/outbound/llm/codex/codex-process.js';
import { ManageChatGptAccount } from '../application/providers/manage-chatgpt-account.js';

export function createChatGptAccount() {
  const codex = new CodexProcess(mcpDataDir());
  return new ManageChatGptAccount(async () => new CodexAccountSession(await codex.open()));
}

export function createChatGptProvider(model?: string) {
  return new CodexChatProvider(new CodexProcess(mcpDataDir()), model);
}
