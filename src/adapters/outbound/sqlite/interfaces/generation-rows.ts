import type { Neighbor } from '../../../../domain/retrieval/interfaces/types.js';

export interface ProfileRow {
  profile: string | null;
}
export interface RevisionRow {
  revision: number;
}
export interface RowId {
  rowid: number;
}
export interface GenerationId {
  id: number;
}
export interface VectorCount {
  n: number;
}
export interface DistanceRow extends Pick<Neighbor, 'entity' | 'kind' | 'hash'> {
  itemKey: string;
  distance: number;
}
