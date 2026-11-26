import type { VectorStoreKind } from './types.js';

export interface UpsertVectorStoreInput {
  id: string;
  kind: VectorStoreKind;
  name: string;
  enabled?: boolean;
  is_default?: boolean;
  config?: Record<string, unknown>;
}
