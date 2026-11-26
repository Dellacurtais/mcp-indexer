import { ProfileModels } from '../adapters/outbound/models/profile-models.js';
import { ProfileModelCache } from '../adapters/outbound/models/profile-model-cache.js';
import type { ModelPort } from '../application/ports/interfaces/semantic-index.js';

/** A server owns its models. A disconnected client can still have ingestion or search work in flight. */
export class DashboardModelSessions {
  private readonly cache = new ProfileModelCache();
  private readonly models = new ProfileModels(this.cache);
  private readonly active = new Set<Promise<unknown>>();
  private closed = false;

  async use<T>(operation: (models: ModelPort) => Promise<T>): Promise<T> {
    if (this.closed) throw new Error('The dashboard is closed');
    const work = operation(this.models);
    this.active.add(work);
    try {
      return await work;
    } finally {
      this.active.delete(work);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    await Promise.allSettled(this.active);
    await this.cache.dispose();
  }
}
