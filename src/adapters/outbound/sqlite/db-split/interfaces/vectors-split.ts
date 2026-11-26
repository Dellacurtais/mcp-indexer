export interface VectorsSplitOutcome {
  status: 'done' | 'skipped' | 'pending';
  reason?: string;
  copied?: number;
}

export interface VectorsSplitDeps {
  centralVectorsPath: string;
  projectVectorsPath: string;
  /** The project's name — the tenant key stamped on its code+snapshot vectors. */
  projectName: string;
  /** vector_ids row count in the project index.db (soft cross-check only). */
  trackedVectorIds?: number;
}

export interface VecParity {
  ok: boolean;
  reason?: string;
  proj: number;
  central: number;
}
