/**
 * Token extraction for the content-index grep pre-filter.
 *
 * `file_contents_fts` is a word index (unicode61): `_`/punctuation split
 * tokens, camelCase does NOT. That means token candidates are NOT a complete
 * superset of regex matches (literal `Change` appears inside the stored token
 * `handlechange`), so callers must NEVER treat "not a candidate" as "cannot
 * match" — the contract is: scan candidates FIRST (bm25-ranked, densest files
 * up front), short-circuit only when the result cap is already reached, and
 * otherwise finish with the remaining files. Exactness preserved; the index
 * only buys ordering + early exit.
 */
export const MAX_TOKENS = 8;

export const MIN_TOKEN_LEN = 3;
