import type { ChatProvider, ToolSpec } from './chat-provider.js';
import type { ExploreStep } from '../../../domain/explorer/interfaces/run.js';
export interface ExplorerTool {
  spec: ToolSpec;
  execute(args: Record<string, unknown>): Promise<string> | string;
}
export type ExplorerProvider = { provider: ChatProvider } | { unavailable: 'unconfigured' | 'disconnected' };
export interface ExplorationRecord {
  projectId: number;
  task: string;
  model: string;
  status: string;
  stopReason: string;
  durationMs: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costUsd: number;
  trail: ExploreStep[];
  report: string;
}
export interface ExplorationJournal {
  record(run: ExplorationRecord, provider: ChatProvider): void;
}
export type ExplorationSnapshot =
  | { status: 'missing' }
  | { status: 'unconfigured' }
  | { status: 'disconnected' }
  | { status: 'provider-error'; message: string }
  | { status: 'error'; id: string; message: string }
  | { status: 'running'; id: string; seconds: number; toolCalls: number; lastTool?: string }
  | {
      status: 'done';
      report: string;
      model: string;
      toolCalls: number;
      spentUsd: number;
      stopReason?: string;
    };
export interface ExplorationActions {
  start(projectId: number, name: string, task: string, scope?: string): Promise<ExplorationSnapshot>;
  poll(id: string): Promise<ExplorationSnapshot>;
}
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
  tools: ReadonlyMap<string, ExplorerTool>;
  projectName: string;
}

export interface ExplorerOptions {
  toolset?: readonly string[];
  maxToolCalls?: number;
  budgetUsd?: number;
  maxTokens?: number;
  reportTokens?: number;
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
