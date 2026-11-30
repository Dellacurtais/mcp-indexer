import type { ProviderCatalog } from '../../../../application/ports/interfaces/provider-catalog.js';
import type { ApiChatProviderId } from '../../../../domain/providers/interfaces/chat-providers.js';
import type { ModelCatalog } from '../../../../domain/providers/interfaces/models.js';
import { ProviderApiTransport } from './api-transport.js';
import {
  ANTHROPIC_CATALOG_PAGES,
  ANTHROPIC_PAGE_SIZE,
  OPENROUTER_KEY_STATUS,
} from './constants/endpoints.js';
import type { ApiModel, ApiModelsResponse } from './interfaces/protocol.js';
import { modelOption, usableChatModel } from './utils/model-option.js';

export class ApiModelCatalog implements ProviderCatalog {
  constructor(private readonly apiFor: (provider: ApiChatProviderId) => ProviderApiTransport) {}

  async models(provider: ApiChatProviderId): Promise<ModelCatalog> {
    const api = this.apiFor(provider);
    try {
      if (provider === 'openrouter') await api.request(OPENROUTER_KEY_STATUS);
      const entries = new Map<string, ApiModel>();
      let cursor: string | undefined;
      for (let page = 0; page < ANTHROPIC_CATALOG_PAGES; page++) {
        const params = new URLSearchParams();
        if (provider === 'anthropic') params.set('limit', String(ANTHROPIC_PAGE_SIZE));
        if (cursor) params.set('after_id', cursor);
        const suffix = params.size ? '?' + params.toString() : '';
        const response: ApiModelsResponse = await api.request('/models' + suffix);
        if (!Array.isArray(response?.data)) throw Error('Catálogo de modelos inválido.');
        for (const model of response.data) {
          if (usableChatModel(provider, model)) entries.set(model.id, model);
        }
        if (
          provider !== 'anthropic' ||
          !response.has_more ||
          !response.last_id ||
          response.last_id === cursor
        )
          break;
        cursor = response.last_id;
      }
      return { models: [...entries.values()].map((model) => modelOption(provider, model)) };
    } catch (error) {
      return { models: [], error: error instanceof Error ? error.message : String(error) };
    }
  }
}
