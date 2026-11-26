export interface ProjectDirectory {
  root: string;
  name: string;
}

export interface ProjectIdentity {
  id: number;
  name: string;
  root_path: string;
}

export interface ProjectRegistration {
  project: ProjectIdentity;
  already_existed: boolean;
}

export interface ProjectSummary extends ProjectIdentity {
  file_count: number;
  symbol_count: number;
  last_indexed: string | null;
}

export interface EmbeddingCoverage {
  embedded: number;
  total: number;
}

export interface ProjectStatus {
  project: ProjectIdentity;
  stats: Pick<ProjectSummary, 'file_count' | 'symbol_count' | 'last_indexed'> & {
    total_lines: number;
    languages: Record<string, number>;
    semantic_stale: number;
  };
  coverage: { files: EmbeddingCoverage; symbols: EmbeddingCoverage; bodies: EmbeddingCoverage };
  cost: { total_usd: number; analysis_usd: number };
}
