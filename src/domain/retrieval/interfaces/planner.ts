import type { SearchMode } from '../../code/interfaces/index.js';

/**
 * Search planner — chooses the cheapest backend that's likely to answer
 * a given query well, instead of paying the full hybrid cost on every
 * call.
 *
 * Defaulting `HybridSearch` to `mode='hybrid'` meant a 500 ms vector
 * round-trip for queries like `parseIdParam` that FTS resolves in
 * 10 ms with higher recall. The planner fixes that by inspecting the
 * query *shape* (it does NOT call an LLM) and emitting a routing
 * decision the search layer can act on.
 *
 *   identifier-shape  → `fts`        (symbol name, function call)
 *   short token list  → `fts`        (1-3 CamelCase / snake_case)
 *   natural language  → `hybrid`     (full sentence, contains stopwords)
 *   question form     → `hybrid`     (starts with how/why/what/where)
 *
 * The decision is returned alongside a short reason so diagnostics can
 * surface it in the dashboard. Future iterations can swap reasons for
 * confidence scores or A/B alternative plans.
 */

export interface RetrievalPlan {
  mode: Exclude<SearchMode, 'auto'>;
  reason: string;
}
