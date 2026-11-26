export type SearchMode = 'auto' | 'fts' | 'hybrid' | 'vector';
export type Scope = `code:${number}` | `docs:${number}`;
export type VectorKind = 'file' | 'symbol' | 'symbol_body' | 'symbol_group' | 'passage';

export interface SemanticProfile {
  model: string;
  revision: string;
  dimensions: number;
  provider: 'local' | 'remote';
  protocol: 'e5' | 'granite' | 'plain';
  endpoint?: string;
  keyEnv?: string;
  reranker?: string;
  rerankEndpoint?: string;
}

export interface IndexItem {
  key: string;
  entity: string;
  kind: VectorKind;
  text: string;
  hash: string;
}

export interface Neighbor {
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

export const e5Profile: SemanticProfile = {
  model: 'Xenova/multilingual-e5-small', provider: 'local', revision: 'main',
  dimensions: 384, protocol: 'e5',
};

export const graniteProfile: SemanticProfile = {
  model: 'onnx-community/granite-embedding-97m-multilingual-r2-ONNX', provider: 'local',
  revision: '536a9f241cb3f02a9c5995a1e708c784bd274859', dimensions: 384, protocol: 'granite',
};
