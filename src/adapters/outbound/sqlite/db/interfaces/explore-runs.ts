export interface ExploreTrailEntry {
  name: string;
  args: Record<string, unknown>;
  ms: number;
  ok: boolean;
  outputBytes: number;
  snippet: string;
}

export interface InsertExploreRunData {
  projectId: number;
  task: string;
  model: string;
  status: string; // 'done' | 'error'
  stopReason: string;
  durationMs: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costUsd: number;
  trail: ExploreTrailEntry[];
  report: string;
}

export interface ExploreRunRow {
  id: number;
  project_id: number;
  task: string;
  model: string;
  status: string;
  stop_reason: string;
  duration_ms: number;
  tool_calls: number;
  input_tokens: number;
  output_tokens: number;
  cached_input_tokens: number;
  cost_usd: number;
  trail: ExploreTrailEntry[];
  report: string;
  created_at: string;
}

/** Lightweight row for the list view (no heavy report/trail columns). */
export type ExploreRunListRow = Omit<ExploreRunRow, 'report' | 'trail'>;

export interface RawRow extends Omit<ExploreRunRow, 'trail'> {
  trail: string;
}
