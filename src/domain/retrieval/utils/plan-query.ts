import {
  CODEY_TOKEN_RE,
  IDENTIFIER_RE,
  QUALIFIED_CALL_RE,
  QUESTION_RE,
  STOPWORDS,
} from '../constants/plan-query.js';
import type { RetrievalPlan } from '../interfaces/planner.js';

export function planQuery(rawQuery: string): RetrievalPlan {
  const query = rawQuery.trim();
  if (query.length === 0) {
    return { mode: 'fts', reason: 'empty query' };
  }

  // Single identifier or qualified name → symbol lookup. FTS on
  // `symbols_fts` resolves these instantly with perfect recall.
  if (IDENTIFIER_RE.test(query) || QUALIFIED_CALL_RE.test(query)) {
    return { mode: 'fts', reason: 'identifier-shaped query' };
  }

  // Natural-language question → embedding-based recall pays off.
  if (QUESTION_RE.test(query)) {
    return { mode: 'hybrid', reason: 'question phrasing' };
  }

  const tokens = query.split(/\s+/).filter(Boolean);

  // Short token list of code-shaped words (e.g. "parseIdParam parseJsonBody")
  // is still a code lookup — don't pay vector cost.
  if (tokens.length > 0 && tokens.length <= 4 && tokens.every((t) => CODEY_TOKEN_RE.test(t))) {
    return { mode: 'fts', reason: 'short code-shaped tokens' };
  }

  // Sentence-ish: contains stopwords or punctuation typical of NL. Hybrid
  // + RRF is the safe default.
  const stopwordHits = tokens.filter((t) => STOPWORDS.has(t.toLowerCase())).length;
  if (stopwordHits >= 2 || tokens.length > 6) {
    return { mode: 'hybrid', reason: 'natural-language query' };
  }

  // Mixed bag — small number of words, no clear signal. Default to fts
  // because the failure mode (missed paraphrase) is recoverable; the
  // failure mode of paying for vector on every call is silent cost.
  return { mode: 'fts', reason: 'short mixed query' };
}
export type { RetrievalPlan } from '../interfaces/planner.js';
