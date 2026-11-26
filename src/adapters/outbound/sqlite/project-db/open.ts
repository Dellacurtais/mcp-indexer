import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { applyTuningPragmas } from '../db/pragmas.js';
import { Database, type DB } from '../db/types.js';
import type { OpenProjectDbOpts } from './interfaces/open.js';

export function openRawProjectDb(dbPath: string, opts: OpenProjectDbOpts = {}): DB {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath, { readonly: !!opts.readonly });
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = 10000');
  db.pragma('foreign_keys = ON'); // intra-file FKs still enforced
  applyTuningPragmas(db); // busy_timeout / temp_store / mmap — shared with index.db
  if (opts.manualCheckpoint !== false && !opts.readonly) {
    db.pragma('wal_autocheckpoint = 0');
  }
  return db;
}
export type { OpenProjectDbOpts } from './interfaces/open.js';
