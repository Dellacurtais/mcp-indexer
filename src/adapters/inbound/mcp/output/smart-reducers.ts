import { SMART_REDUCERS } from './constants/smart-reducers.js';
import { jsonCrush } from './reducers/json-crush.js';
export { SMART_REDUCERS } from './constants/smart-reducers.js';
export type { ReducerInput, ReducerOutput } from './interfaces/smart-reducers.js';
export {
  reduceGitPushPullBody,
  reduceGitStatusBody,
  reduceLogsDedupeBody,
  reduceNpmInstallBody,
  reduceTestRunnerBody,
} from './utils/command-output.js';
export { reduceGrep } from './utils/grep.js';
export { reduceLsFindBody, reduceRunCommand } from './utils/reduce-run.js';
export { reduceGitDiff, reduceGitLog } from './utils/version-control.js';

/**
 * Apply the reducer registered for `toolName`. When there's no name-specific
 * reducer, fall back to `jsonCrush` (content-type detection for generic
 * JSON-array / NDJSON outputs). Returns the possibly-reduced content.
 *
 * Always idempotent: applying twice yields the same result as applying once
 * because every reducer short-circuits when `content.length <= cap`.
 *
 * `opts.query` (the latest user-turn text) is consumed only by the content-type
 * fallback to rank rows by relevance. It is captured once at tool-finalize and
 * the shaped result is persisted, so query-dependence never thrashes the cache.
 */
export function applySmartReducer(
  toolName: string,
  content: string,
  cap: number,
  opts?: { query?: string },
): string {
  const fn = SMART_REDUCERS[toolName];
  if (fn) {
    const out = fn({ content, cap });
    return out.applied ? out.content : content;
  }
  const crushed = jsonCrush({ content, cap, query: opts?.query });
  return crushed.applied ? crushed.content : content;
}
