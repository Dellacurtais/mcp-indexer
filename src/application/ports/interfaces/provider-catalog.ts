import type { ApiChatProviderId } from '../../../domain/providers/interfaces/chat-providers.js';
import type { ModelCatalog } from '../../../domain/providers/interfaces/models.js';

export interface ProviderCatalog {
  models(provider: ApiChatProviderId): Promise<ModelCatalog>;
}
