import type DatabaseConstructor from 'better-sqlite3';

export type VecDB = InstanceType<typeof DatabaseConstructor>;

/** A vec0 row as read back from the central store. `embedding` is the raw
 *  float32 byte blob (a Buffer under better-sqlite3) — re-bound verbatim. */
export interface VecRow {
  vid: string;
  embedding: Buffer;
  namespace: string | null;
  project_name: string | null;
  type: string | null;
  ref_id: string | null;
}
