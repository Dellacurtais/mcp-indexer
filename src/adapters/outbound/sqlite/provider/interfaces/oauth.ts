export interface SetOAuthInput {
  provider_id: string;
  access_token: string;
  refresh_token?: string | null;
  expires_at?: number | null;
  scope?: string | null;
  extra?: Record<string, unknown>;
}
