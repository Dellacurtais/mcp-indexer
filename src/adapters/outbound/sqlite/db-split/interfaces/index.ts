import type { DB } from '../../db/types.js';
import type { SplitClass } from '../manifest.js';

export interface SplitDeps {
  /** Central DB handle — source for the copy + marker store. */
  central: DB;
  /** Central DB file path — for ATTACH + the one-time backup. */
  centralDbPath: string;
  /** Target project DB file path. */
  projectDbPath: string;
  projectId: number;
  /** Opens a fresh project DB at `path` with the full schema applied. */
  openFreshProjectDb: (path: string) => DB;
  classes?: SplitClass[];
  /** When 'immediate', purge central rows after verify. Default: defer (no purge). */
  purgeMode?: 'defer' | 'immediate';
}

export interface SplitOutcome {
  status: 'done' | 'failed' | 'skipped';
  reason?: string;
  copied?: number;
}
