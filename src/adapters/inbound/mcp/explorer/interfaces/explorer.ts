import type { ChatProvider } from '../../../../outbound/llm/interfaces/chat-provider.js';
import type { ToolContext } from '../../interfaces/context.js';
import type { McpTool } from '../../tool.js';

/** One entry in the explorer's tool-call trail (telemetry; summarized). */
export interface ToolCallRecord {
  name: string;
  args: Record<string, unknown>;
  ms: number;
  ok: boolean;
  outputBytes: number;
  snippet: string;
}

export interface ExplorerDeps {
  provider: ChatProvider;
  registry: Map<string, McpTool>;
  ctx: ToolContext;
  projectName: string;
}

export interface ExplorerOptions {
  toolset?: readonly string[];
  maxToolCalls?: number;
  budgetUsd?: number;
  maxTokens?: number;
  toolOutputChars?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (e: { type: 'tool' | 'turn'; detail: string; calls: number }) => void;
}

export type ExplorerStop = 'final' | 'max-calls' | 'budget' | 'aborted' | 'timeout' | 'no-progress' | 'error';

export interface ExplorerResult {
  report: string;
  toolCalls: number;
  spentUsd: number;
  usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number };
  trail: ToolCallRecord[];
  durationMs: number;
  stopReason: ExplorerStop;
}
