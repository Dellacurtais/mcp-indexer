import type { ChatGptLoginAttempt, ChatGptSession } from '../../ports/interfaces/chatgpt-account.js';

export interface PendingChatGptLogin {
  attempt: ChatGptLoginAttempt;
  session: ChatGptSession;
}
