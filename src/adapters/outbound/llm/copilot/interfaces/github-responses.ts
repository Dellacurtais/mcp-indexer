export interface GithubPollResponse {
  error?: string;
  interval?: number;
  access_token?: string;
  scope?: string;
}

export interface CopilotExchangeResponse {
  token: string;
  expires_at: number;
  refresh_in?: number;
  endpoints?: Record<string, string>;
}
