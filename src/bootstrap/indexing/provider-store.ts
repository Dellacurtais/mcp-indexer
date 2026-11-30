import type { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';
import { ProviderStore } from '../../adapters/outbound/sqlite/provider-store.js';

export function createAndSeedProviderStore(db: CodeIndexDB): ProviderStore {
  const store = new ProviderStore(db.raw());
  store.seedFromEnvIfEmpty();
  return store;
}
