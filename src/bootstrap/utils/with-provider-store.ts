import { loadConfig } from '../../adapters/outbound/config/config.js';
import { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';
import { ProviderStore } from '../../adapters/outbound/sqlite/provider-store.js';

export function withProviderStore<T>(operation: (store: ProviderStore) => T): T {
  const database = new CodeIndexDB(loadConfig().dbPath);
  try {
    const store = new ProviderStore(database.raw());
    store.seedFromEnvIfEmpty();
    return operation(store);
  } finally {
    database.close();
  }
}
