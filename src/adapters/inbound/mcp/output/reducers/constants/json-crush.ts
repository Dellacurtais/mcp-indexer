/** Min rows before crushing is worthwhile (small arrays aren't the problem). */
export const MIN_ROWS = 8;

/** Rows kept verbatim at each end regardless of score. */
export const ANCHOR = 3;

/** Above this, bail to the blind head-cut to avoid pathological latency. */
export const MAX_ROWS = 50_000;

/** Reserve for the trailing marker so the result stays near `cap`. */
export const MARKER_RESERVE = 200;

/** Fraction of non-empty lines that must parse as JSON to treat as NDJSON. */
export const NDJSON_MIN_RATIO = 0.8;

/** Cap on query text fed to the tokenizer (guards against giant prompts). */
export const QUERY_MAX = 4000;
