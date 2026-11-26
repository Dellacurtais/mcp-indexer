// file content sent per analyze call

export interface EnrichOpts {
  limit?: number;
  budget?: number;
  model?: string;
  kind?: string; // 'bedrock' | 'mock'
  inference?: boolean;
  dryRun?: boolean;
  synthesize?: boolean;
  minLines?: number;
}
