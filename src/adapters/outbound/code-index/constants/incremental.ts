/**
 * Idle TTL for the shared extractor. The coder runner calls this after
 * every edit, so usage comes in bursts; five quiet minutes means the agent
 * stopped and the parsers can go. Re-creation is cheap (~10-50ms/grammar,
 * wasm in page cache). Honest caveat: disposing does NOT shrink RSS on the
 * main process (emscripten heap never returns memory and `Language` has no
 * `delete()` in web-tree-sitter 0.24.7) — this is a growth ceiling and a
 * clean shutdown path; the real tree-sitter RAM return is the worker pool's
 * idle shutdown. Default in code; `MCP_TS_IDLE_TTL_MS` overrides, 0 = off.
 */
export const DEFAULT_TS_IDLE_TTL_MS = 5 * 60_000;
