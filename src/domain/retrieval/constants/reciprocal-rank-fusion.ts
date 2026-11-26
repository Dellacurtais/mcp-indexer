/**
 * Reciprocal Rank Fusion — combines multiple ranked lists into one.
 *
 * Extracted verbatim from `packages/indexer/src/search/hybrid.ts:342-382`
 * (`rrfMerge`). The semantics are preserved: each list contributes a per-rank
 * score `1 / (K + rank + 1)` and identical candidates have their scores
 * summed.
 *
 * Why a free function (not a Scorer trait): callers that already have
 * pre-ranked lists from multiple sources use this as a merge step before
 * feeding into the framework. The framework's `Scorer` operates on a
 * single candidate set; RRF operates on N candidate sets.
 *
 * For a Scorer-style usage where the framework already has a single ranked
 * set, see `recency-decay.ts` or `weighted-sum.ts`.
 */
export const RRF_DEFAULT_K = 60;
