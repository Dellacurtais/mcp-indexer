export interface InsertCostData {
  projectId: number;
  runId?: number;
  provider: string;
  model: string;
  operation: 'analysis' | 'embedding' | 'explore';
  filePath?: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface RunCostSummary {
  cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  embedding_tokens: number;
}
