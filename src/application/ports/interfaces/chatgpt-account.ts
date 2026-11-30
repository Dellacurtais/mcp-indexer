import type { ChatGptStatus } from '../../../domain/providers/interfaces/chatgpt-account.js';
import type { ModelCatalog } from '../../../domain/providers/interfaces/models.js';

export interface ChatGptLoginAttempt {
  id: string;
  authorizationUrl: string;
  completion: Promise<boolean>;
}

export interface ChatGptSession {
  status(): Promise<ChatGptStatus>;
  begin(): Promise<ChatGptLoginAttempt>;
  cancel(id: string): Promise<void>;
  logout(): Promise<void>;
  models(): Promise<ModelCatalog>;
  close(): Promise<void>;
}

export interface ChatGptAccountActions {
  status(): Promise<ChatGptStatus>;
  start(): Promise<ChatGptStatus>;
  cancel(): Promise<ChatGptStatus>;
  logout(): Promise<ChatGptStatus>;
  models(): Promise<ModelCatalog>;
  close(): Promise<void>;
}
