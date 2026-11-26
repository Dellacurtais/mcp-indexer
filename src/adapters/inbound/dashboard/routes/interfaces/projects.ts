export interface ProjectSummary {
  id: number;
  name: string;
  root_path: string;
  file_count: number;
  symbol_count: number;
  last_indexed: string | null;
}

export interface EmbeddingCoverage {
  embedded: number;
  total: number;
}

export interface ProjectStatus {
  project: Pick<ProjectSummary, 'id' | 'name' | 'root_path'>;
  stats: Pick<ProjectSummary, 'file_count' | 'symbol_count' | 'last_indexed'> & {
    total_lines: number;
    languages: Record<string, number>;
    semantic_stale: number;
  };
  coverage: { files: EmbeddingCoverage; symbols: EmbeddingCoverage; bodies: EmbeddingCoverage };
  cost: { total_usd: number; analysis_usd: number };
}
