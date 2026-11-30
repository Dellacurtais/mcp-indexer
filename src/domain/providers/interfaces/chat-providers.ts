export type ApiChatProviderId = 'openrouter' | 'openai' | 'anthropic';
export type ChatProviderId = ApiChatProviderId | 'chatgpt' | 'copilot' | 'bedrock';
export interface TokenPrice {
  inPerMTok: number;
  outPerMTok: number;
}
export interface ApiChatProviderInfo {
  label: string;
  keyEnv: string;
  defaultModel: string;
  defaultPrice: TokenPrice;
}
