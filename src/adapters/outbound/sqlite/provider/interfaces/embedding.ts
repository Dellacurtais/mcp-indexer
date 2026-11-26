import type { EmbeddingKind } from './types.js';

export interface UpsertEmbeddingInput {
  id: string;
  kind: EmbeddingKind;
  name: string;
  enabled?: boolean;
  is_default?: boolean;
  config?: Record<string, unknown>;
}
