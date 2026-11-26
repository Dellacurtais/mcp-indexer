import { ProjectDb } from './handle.js';
import type { ProjectDbPoolOpts } from './interfaces/pool.js';

export class ProjectDbPool {
  /** Insertion-ordered Map doubles as the LRU recency list. */
  private readonly entries = new Map<number, ProjectDb>();
  private readonly opts: Required<Pick<ProjectDbPoolOpts, 'maxOpen' | 'idleTtlMs'>> & ProjectDbPoolOpts;
  private sweeper: ReturnType<typeof setInterval> | null = null;

  constructor(opts: ProjectDbPoolOpts) {
    this.opts = { maxOpen: 8, idleTtlMs: 60_000, ...opts };
  }

  /** Get (opening if needed) the handle for a project; bumps LRU recency. */
  get(projectId: number): ProjectDb {
    const hit = this.entries.get(projectId);
    if (hit) {
      hit.touch();
      this.bump(projectId);
      return hit;
    }
    const { dbPath } = this.opts.resolve(projectId);
    const pdb = new ProjectDb(projectId, dbPath, {
      ...this.opts.openOpts,
      readonly: this.opts.readonly,
      now: this.opts.now,
    });
    this.entries.set(projectId, pdb);
    this.evictOverCap();
    return pdb;
  }

  has(projectId: number): boolean {
    return this.entries.has(projectId);
  }

  /** Close + drop a single project (checkpoint TRUNCATE first). */
  evict(projectId: number): void {
    const pdb = this.entries.get(projectId);
    if (!pdb) return;
    this.entries.delete(projectId);
    pdb.checkpointAndClose();
  }

  /** Evict every handle idle longer than the TTL. */
  sweepIdle(): void {
    for (const [id, pdb] of [...this.entries]) {
      if (pdb.idleMs > this.opts.idleTtlMs) {
        this.entries.delete(id);
        pdb.checkpointAndClose();
      }
    }
  }

  /** Start a background idle sweep. No-op if already running. */
  startSweeper(intervalMs = 30_000): void {
    if (this.sweeper) return;
    this.sweeper = setInterval(() => this.sweepIdle(), intervalMs);
    this.sweeper.unref?.();
  }

  /** Close all handles and stop the sweeper. Call on process shutdown. */
  closeAll(): void {
    if (this.sweeper) {
      clearInterval(this.sweeper);
      this.sweeper = null;
    }
    for (const pdb of this.entries.values()) pdb.checkpointAndClose();
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  private bump(id: number): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.entries.delete(id);
    this.entries.set(id, e);
  }

  private evictOverCap(): void {
    while (this.entries.size > this.opts.maxOpen) {
      const oldest = this.entries.keys().next().value as number | undefined;
      if (oldest === undefined) break;
      const pdb = this.entries.get(oldest)!;
      this.entries.delete(oldest);
      pdb.checkpointAndClose();
    }
  }
}
export type { ProjectDbPoolOpts } from './interfaces/pool.js';
