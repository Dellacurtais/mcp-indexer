export interface AwsCreds {
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
}

export interface ModelOption {
  /** Raw foundation model id (what the user thinks they picked). */
  id: string;
  /** Human label — `modelName` from Bedrock, or a cleaned-up id fallback. */
  label: string;
  /** `providerName` (Amazon, Anthropic, Meta, Mistral, …). */
  provider: string;
  /** Whether a regional inference profile is needed for this model. */
  needsInference: boolean;
  /** The id to actually pass to Converse (prefix resolved from region). */
  resolvedId: string;
  /** Does it support response streaming (informational). */
  supportsStream: boolean;
  /** Rough USD per million tokens, derived from priceFor() for cost preview. */
  price: { inPerMTok: number; outPerMTok: number };
}

export interface BedrockControlSdk {
  BedrockClient: new (cfg: unknown) => { send: (cmd: unknown) => Promise<unknown> };
  ListFoundationModelsCommand: new (input: unknown) => unknown;
  ListInferenceProfilesCommand: new (input: unknown) => unknown;
}

export interface FoundationModelSummary {
  modelId?: string;
  modelName?: string;
  providerName?: string;
  inputModalities?: string[];
  outputModalities?: string[];
  responseStreamingSupported?: boolean;
  modelLifecycle?: { status?: string };
}

export interface InferenceProfileSummary {
  inferenceProfileId?: string;
  inferenceProfileName?: string;
  type?: string;
  status?: string;
  models?: Array<{ modelName?: string; modelArn?: string }>;
}

// ─── tiny TTL cache keyed by region+access key ────────────────────────────────
export interface CacheEntry {
  expires: number;
  models: ModelOption[];
}
