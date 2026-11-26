import type { ExplorerOptions } from '../../../../application/ports/interfaces/exploration.js';
import { EXPLORER_LIMITS } from '../../../../domain/explorer/constants/limits.js';
const positiveInteger = (v: string | undefined, d: number): number => {
  const n = v != null ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : d;
};

const nonnegativeAmount = (v: string | undefined, d: number): number => {
  const n = v != null ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : d;
};

export function explorerOptions(env: NodeJS.ProcessEnv): ExplorerOptions {
  return {
    maxToolCalls: positiveInteger(env.MCP_EXPLORE_MAX_CALLS, EXPLORER_LIMITS.maxToolCalls),
    budgetUsd: nonnegativeAmount(env.MCP_EXPLORE_BUDGET, EXPLORER_LIMITS.budgetUsd),
    maxTokens: positiveInteger(env.MCP_EXPLORE_MAX_TOKENS, EXPLORER_LIMITS.maxTokens),
    reportTokens: positiveInteger(env.MCP_EXPLORE_REPORT_TOKENS, EXPLORER_LIMITS.reportTokens),
    toolOutputChars: positiveInteger(env.MCP_EXPLORE_TOOL_OUTPUT_CHARS, EXPLORER_LIMITS.toolOutputChars),
    timeoutMs: positiveInteger(env.MCP_EXPLORE_TIMEOUT_MS, EXPLORER_LIMITS.timeoutMs),
  };
}
