export interface Rankable {
  /** Stable identity used to detect duplicates across lists. */
  candidateId: string;
}

export interface RankedSource<T extends Rankable> {
  /** Optional name for diagnostics — e.g. 'fts' / 'vector'. */
  name?: string;
  weight?: number;
  items: T[];
}

export interface RrfMergeOptions {
  /** RRF constant K — defaults to 60 (Cormack et al). */
  k?: number;
  /** Cap on output length. Defaults to no cap. */
  limit?: number;
}
