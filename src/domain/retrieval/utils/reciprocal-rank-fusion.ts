import { RRF_DEFAULT_K } from '../constants/reciprocal-rank-fusion.js';
import type { Rankable, RankedSource, RrfMergeOptions } from '../interfaces/rank-fusion.js';
export { RRF_DEFAULT_K } from '../constants/reciprocal-rank-fusion.js';
export type { Rankable, RankedSource, RrfMergeOptions } from '../interfaces/rank-fusion.js';

/**
 * Merge N ranked lists via Reciprocal Rank Fusion. The output preserves the
 * first occurrence of each candidate (so per-source metadata isn't lost) and
 * attaches the fused score under `rrfScore`.
 */
export function rrfMerge<T extends Rankable>(
  sources: ReadonlyArray<RankedSource<T>>,
  options: RrfMergeOptions = {},
): Array<T & { rrfScore: number }> {
  const k = options.k ?? RRF_DEFAULT_K;
  const scoreMap = new Map<string, T & { rrfScore: number }>();

  for (const src of sources) {
    const voted = new Set<string>();
    for (let rank = 0; rank < src.items.length; rank++) {
      const item = src.items[rank];
      if (voted.has(item.candidateId)) continue;
      voted.add(item.candidateId);
      const score = (src.weight ?? 1) / (k + voted.size);
      const existing = scoreMap.get(item.candidateId);
      if (existing) {
        existing.rrfScore += score;
      } else {
        scoreMap.set(item.candidateId, Object.assign({}, item, { rrfScore: score }));
      }
    }
  }

  const merged = Array.from(scoreMap.values()).sort((a, b) => b.rrfScore - a.rrfScore);
  return options.limit != null ? merged.slice(0, options.limit) : merged;
}
