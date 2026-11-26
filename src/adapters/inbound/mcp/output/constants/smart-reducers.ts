import type { ReducerInput, ReducerOutput } from '../interfaces/smart-reducers.js';
import { reduceGrep } from '../utils/grep.js';
import { reduceRunCommand } from '../utils/reduce-run.js';
import { reduceGitDiff, reduceGitLog } from '../utils/version-control.js';

/**
 * Tool-name → reducer mapping. The runner consults this BEFORE applying the
 * blind push-time cap. A tool with no entry falls through to the original
 * head-cut behaviour. Add reducers conservatively — every entry is part of
 * the bit-stable contract.
 */
export const SMART_REDUCERS: Record<string, (input: ReducerInput) => ReducerOutput> = {
  git_log: reduceGitLog,
  git_diff: reduceGitDiff,
  grep_code: reduceGrep,
  mcp__grep_code: reduceGrep,
  run_command: reduceRunCommand,
};
