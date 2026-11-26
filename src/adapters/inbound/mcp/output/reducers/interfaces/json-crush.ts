/**
 * json-crush — a CONTENT-TYPE reducer for large structured tool outputs.
 *
 * The per-tool SMART_REDUCERS (git_log, grep, run_command, …) key off the TOOL
 * NAME. But a lot of context waste comes from generic tools (MCP servers,
 * code_exec) that return big, redundant JSON arrays / NDJSON and have no
 * name-specific reducer — those fall through to a blind head-cut. This reducer
 * keys off the CONTENT TYPE instead. When a tool result is a JSON array (or
 * NDJSON) it:
 *
 *   1. drops exact-duplicate rows,
 *   2. (optionally) ranks rows by lexical overlap with the current user query,
 *   3. always keeps the first/last few rows as anchors (top results / latest),
 *   4. fills a char budget (~cap) with the highest-ranked survivors,
 *   5. emits a deterministic marker describing what was elided.
 *
 * Like every reducer it is deterministic (stable sort; the marker depends only
 * on counts, never on turn/context) and idempotent (no-op when the content
 * already fits the cap). The shaped bytes are produced once at tool-finalize
 * time and persisted, so they stay byte-stable across turns and never thrash
 * the prefix cache — even though the query-relevance step is query-dependent,
 * the reducer is never re-run on resume (that path uses buildToolResultBlock).
 *
 * Fase 1 is lossy: elided rows are gone — re-run the tool with narrower params
 * to recover. Fase 2 (wiring the dormant ToolOutputStore spill) will let the
 * marker carry an `output_id` so `get_tool_output` recovers dropped rows.
 */

export interface JsonCrushInput {
  content: string;
  cap: number;
  /** Latest user-turn text; when present, rows are ranked by overlap with it. */
  query?: string;
}

export interface JsonCrushOutput {
  content: string;
  /** True only when the reducer actually shrank the content. */
  applied: boolean;
}

export interface Row {
  /** Original index — drives output ordering and the stable tie-break. */
  idx: number;
  /** Serialized text used for dedup, scoring and re-emit. */
  text: string;
}
