import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SqliteDatabase as Database } from '../constants/native-modules.js';
import { applyTuningPragmas } from '../db/pragmas.js';
import { CODE_VECTOR_WHERE, TABLE } from './constants/vectors-io.js';
import type { VecDB, VecRow } from './interfaces/vectors-io.js';

/** Open a raw vec0 connection with the sqlite-vec extension loaded. Caller closes. */
export async function openVecConn(path: string, opts?: { readonly?: boolean }): Promise<VecDB> {
  // The project vectors.db sibling dir may not exist yet — create it (a readonly
  // open never creates a file, so only for writers). better-sqlite3 does NOT
  // mkdir parents like openRawProjectDb does.
  if (!opts?.readonly && path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { readonly: !!opts?.readonly });
  if (!opts?.readonly) {
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    applyTuningPragmas(db);
  }
  const sqliteVec = (await import('sqlite-vec')) as { load: (db: VecDB) => void };
  sqliteVec.load(db);
  return db;
}

export function vecTableExists(db: VecDB): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(TABLE);
}

export function readOutProjectVectors(central: VecDB, projectName: string): VecRow[] {
  return central
    .prepare(
      `SELECT vid, embedding, namespace, project_name, type, ref_id FROM ${TABLE} WHERE ${CODE_VECTOR_WHERE}`,
    )
    .all(projectName) as VecRow[];
}

/**
 * Re-insert rows into a FRESH project vectors.db, preserving vid + raw embedding.
 * The table dimension is derived from the first embedding's byte length (float32,
 * 4 bytes/component). Metadata is coalesced to '' (vec0 0.1.9+ rejects NULL).
 */
export function reinsertVectors(proj: VecDB, rows: VecRow[]): number {
  if (rows.length === 0) return 0;
  const dim = Math.floor(rows[0].embedding.byteLength / 4);
  proj.exec(
    `CREATE VIRTUAL TABLE IF NOT EXISTS ${TABLE} USING vec0(
       vid TEXT PRIMARY KEY, embedding float[${dim}],
       namespace TEXT, project_name TEXT, type TEXT, ref_id TEXT
     )`,
  );
  const ins = proj.prepare(
    `INSERT INTO ${TABLE}(vid, embedding, namespace, project_name, type, ref_id) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const tx = proj.transaction((rs: VecRow[]) => {
    for (const r of rs) {
      ins.run(r.vid, r.embedding, r.namespace ?? '', r.project_name ?? '', r.type ?? '', r.ref_id ?? '');
    }
  });
  tx(rows);
  return rows.length;
}

export function countProjectVectors(central: VecDB, projectName: string): number {
  return (
    central.prepare(`SELECT COUNT(*) AS n FROM ${TABLE} WHERE ${CODE_VECTOR_WHERE}`).get(projectName) as {
      n: number;
    }
  ).n;
}

export function countAllVectors(db: VecDB): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM ${TABLE}`).get() as { n: number }).n;
}
export type { VecDB, VecRow } from './interfaces/vectors-io.js';
