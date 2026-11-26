export interface ExploreRunSummary {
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
  created_at: string;
}

export interface ExploreStep {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
  outputBytes: number;
  snippet: string;
}

export interface ExploreRunDetail extends ExploreRunSummary {
  trail: ExploreStep[];
  report: string;
}
