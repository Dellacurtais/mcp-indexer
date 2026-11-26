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

export interface ModelCatalog {
  models: ModelOption[];
  region?: string;
  error?: string;
  hint?: string;
}
