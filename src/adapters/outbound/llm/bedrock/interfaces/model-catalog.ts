import type { ModelOption } from '../../../../../domain/providers/interfaces/models.js';

export interface CachedBedrockCatalog {
  key: string;
  expiresAt: number;
  models: ModelOption[];
}
