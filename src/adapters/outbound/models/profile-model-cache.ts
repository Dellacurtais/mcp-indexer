import type { Extractor } from './interfaces/profile-models.js';
import type { LocalReranker } from './providers/local-reranker.js';

export class ProfileModelCache {
  readonly extractors = new Map<string, Promise<Extractor>>();
  readonly rankers = new Map<string, LocalReranker>();

  async dispose(): Promise<void> {
    const extractors = [...this.extractors.values()],
      rankers = [...this.rankers.values()];
    this.extractors.clear();
    this.rankers.clear();
    await Promise.allSettled([
      ...extractors.map(async (entry) => (await entry).dispose()),
      ...rankers.map((ranker) => ranker.dispose()),
    ]);
  }
}
