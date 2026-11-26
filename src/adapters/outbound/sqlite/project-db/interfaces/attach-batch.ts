import type { DB } from '../../db/types.js';
import { type AttachTarget } from '../attach.js';

export interface FanOutOpts<R> {
  /** Open a fresh read-only central connection (one per batch; closed after). */
  centralOpener: () => DB;
  targets: AttachTarget[];
  /** Runs against one attached batch; receives the central DB + the live aliases. */
  perBatch: (db: DB, aliases: string[]) => R[];
  /** Merge/re-rank results gathered across all batches. Defaults to identity. */
  merge?: (all: R[]) => R[];
}
