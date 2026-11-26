import type { RerankerKind } from './types.js';

export interface UpsertRerankerInput {
  id: string;
  kind: RerankerKind;
  name: string;
  enabled?: boolean;
  is_default?: boolean;
  config?: Record<string, unknown>;
}
