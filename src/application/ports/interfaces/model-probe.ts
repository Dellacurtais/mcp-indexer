export interface ModelProbeResult {
  expected: string;
  embedding?: { model: string; dimensions: number; passages: number; nearest: string };
  reranking?: { model: string; order: string[] };
  errors: string[];
}

export interface ModelProbe {
  execute(name: string, options: Record<string, unknown>): Promise<ModelProbeResult>;
}
