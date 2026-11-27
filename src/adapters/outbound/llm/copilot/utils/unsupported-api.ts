import { UNSUPPORTED_COPILOT_API } from '../constants/chat-provider.js';

export function isUnsupportedApi(message: string): boolean {
  return UNSUPPORTED_COPILOT_API.test(message);
}
