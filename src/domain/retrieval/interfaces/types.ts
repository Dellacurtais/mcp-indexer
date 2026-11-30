export type SearchMode = 'auto' | 'fts' | 'hybrid' | 'vector';

export type Scope = `code:${number}` | `docs:${number}`;

export type VectorKind = 'file' | 'symbol' | 'symbol_body' | 'symbol_group' | 'passage';

export interface SemanticProfile {
  model: string;
  revision: string;
  dimensions: number;
  provider: 'local' | 'remote';
  protocol: 'e5' | 'granite' | 'plain' | 'input-type';
  endpoint?: string;
  keyEnv?: string;
  credentialSource?: 'codestudio-openrouter';
  reranker?: string;
  rerankEndpoint?: string;
  rerankKeyEnv?: string;
}

export interface IndexItem {
  key: string;
  entity: string;
  kind: VectorKind;
  text: string;
  hash: string;
}

export interface Neighbor {
  itemKey?: string;
  entity: string;
  kind: VectorKind;
  hash: string;
  score: number;
}

export interface Generation {
  id: number;
  profile: SemanticProfile;
  manifest: string;
  expected: number;
}

export interface SemanticReport {
  generation?: number;
  hits: Neighbor[];
  error?: string;
}
