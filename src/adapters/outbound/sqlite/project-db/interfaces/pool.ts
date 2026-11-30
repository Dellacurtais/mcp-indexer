import { type NowFn } from '../handle.js';
import type { OpenProjectDbOpts } from '../open.js';

export interface ProjectDbPoolOpts {
  /** Resolve a project id to its DB path. Injected to avoid a store import cycle. */
  resolve: (projectId: number) => { dbPath: string };
  /** Max open handles; kept < ATTACH cap so federation can still attach. Default 8. */
  maxOpen?: number;
  /** Evict + checkpoint(TRUNCATE) handles idle longer than this. Default 60s. */
  idleTtlMs?: number;
  readonly?: boolean;
  now?: NowFn;
  openOpts?: OpenProjectDbOpts;
}
