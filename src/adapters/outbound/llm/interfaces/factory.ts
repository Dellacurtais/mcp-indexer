export interface CreateChatProviderOpts {
  /** Provider kind: 'copilot' | 'bedrock'. Falls back to `providerId`. */
  kind?: string;
  providerId?: string;
  model?: string;
  inference?: boolean;
  region?: string;
}
