import { ProfileModelCache } from '../profile-model-cache.js';

export const sharedModelCache = new ProfileModelCache();
export function disposeModels(): Promise<void> {
  return sharedModelCache.dispose();
}
