import type { ProviderStore } from '../../adapters/outbound/sqlite/provider-store.js';

export interface EnrichmentProviderOptions {
  kind?: string;
  model?: string;
  inference?: boolean;
  store?: ProviderStore;
}
