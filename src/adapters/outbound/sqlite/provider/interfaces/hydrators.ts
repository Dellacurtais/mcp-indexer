export interface ProviderConfigRaw {
  id: string;
  name: string;
  kind: string;
  base_url: string | null;
  api_key: string | null;
  auth_mode: string;
  enabled: number;
  use_for_agent: number;
  use_for_coder: number;
  use_for_general: number;
  is_default: number;
  extra: string | null;
  fallback_provider_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderModelRaw {
  provider_id: string;
  model_id: string;
  mode: string;
  name: string;
  context_window: number | null;
  default_max_tokens: number | null;
  can_reason: number;
  supports_attachments: number;
  enabled: number;
  source: string;
  updated_at: string;
  display_name: string | null;
  description: string | null;
  default_reasoning_level: string | null;
  supported_reasoning_levels: string | null;
  apply_patch_tool_type: string | null;
  available_in_plans: string | null;
  minimal_client_version: string | null;
  visibility: string | null;
  supported_in_api: number | null;
  input_modalities: string | null;
  max_tools: number | null;
}

export interface OAuthTokenRaw {
  provider_id: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: number | null;
  scope: string | null;
  extra: string | null;
  updated_at: string;
}

export interface EmbeddingConfigRaw {
  id: string;
  kind: string;
  name: string;
  enabled: number;
  is_default: number;
  config: string;
  updated_at: string;
}

export interface VectorStoreConfigRaw {
  id: string;
  kind: string;
  name: string;
  enabled: number;
  is_default: number;
  config: string;
  updated_at: string;
}

export interface RerankerConfigRaw {
  id: string;
  kind: string;
  name: string;
  enabled: number;
  is_default: number;
  config: string;
  updated_at: string;
}
