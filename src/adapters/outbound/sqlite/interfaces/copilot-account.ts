import type { ProviderStore } from '../provider-store.js';

export type WithProviderStore = <T>(operation: (store: ProviderStore) => T) => T;
