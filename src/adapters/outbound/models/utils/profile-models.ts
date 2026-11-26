import type { Extractor } from '../interfaces/profile-models.js';
import type { LocalReranker } from '../providers/local-reranker.js';
export const extractors = new Map<string, Promise<Extractor>>();
export const rankers = new Map<string, LocalReranker>();

export async function disposeModels(): Promise<void> {
  const pending = [...extractors.values()];
  extractors.clear();
  await Promise.allSettled(pending.map(async (p) => (await p).dispose()));
  await Promise.allSettled([...rankers.values()].map((r) => r.dispose()));
  rankers.clear();
}
