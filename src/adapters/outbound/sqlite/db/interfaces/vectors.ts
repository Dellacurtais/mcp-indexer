export type VectorType = 'file' | 'symbol' | 'symbol_body' | 'snapshot';

export interface VectorIdInput {
  vectorId: string;
  filePath?: string;
  type: VectorType;
}

export interface PendingDeleteInput {
  vector_id: string;
  project_name?: string | null;
  error?: string | null;
}
