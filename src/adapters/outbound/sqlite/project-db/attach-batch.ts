import type { DB } from '../db/types.js';
import { ATTACH_BATCH, withAttachedProjects } from './attach.js';
import type { FanOutOpts } from './interfaces/attach-batch.js';

export function fanOutProjects<R>(opts: FanOutOpts<R>): R[] {
  const { centralOpener, targets, perBatch } = opts;
  const merge = opts.merge ?? ((all: R[]) => all);
  const out: R[] = [];
  for (let i = 0; i < targets.length; i += ATTACH_BATCH) {
    const batch = targets.slice(i, i + ATTACH_BATCH);
    const db = centralOpener();
    try {
      out.push(...withAttachedProjects(db, batch, perBatch));
    } finally {
      db.close();
    }
  }
  return merge(out);
}

/**
 * Probe the connection's real `SQLITE_MAX_ATTACHED` from compile options.
 * Returns the cap, or null if not advertised (older builds). Used by tests and
 * to log a warning if ATTACH_BATCH is ever set too high for the shipped build.
 */
export function attachedDbCap(db: DB): number | null {
  const rows = db.pragma('compile_options') as Array<{ compile_options: string }>;
  for (const r of rows) {
    const m = /^MAX_ATTACHED=(\d+)$/.exec(r.compile_options);
    if (m) return Number(m[1]);
  }
  return null;
}
export type { FanOutOpts } from './interfaces/attach-batch.js';
