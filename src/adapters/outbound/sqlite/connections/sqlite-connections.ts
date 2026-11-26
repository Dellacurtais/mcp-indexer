import { projectDbFlags, type ProjectDbFlags } from '../../config/config.js';
import type { VectorStore } from '../../vector-stores/factory.js';
import {
  centralVectorsPath,
  projectVectorsPath,
  purgeProjectIndex,
  splitProject,
  splitProjectVectors,
  type SplitOutcome,
} from '../db-split/index.js';
import { applyTuningPragmas } from '../db/pragmas.js';
import * as projects from '../db/projects.js';
import { initSchema } from '../db/schema/index.js';
import { Database, type DB } from '../db/types.js';
import * as vectors from '../db/vectors.js';
import { getSchemaVersion, runMigrations } from '../migrations/index.js';
import {
  initProjectSchema,
  openRawProjectDb,
  ProjectDbPool,
  resolveProjectDbLocation,
} from '../project-db/index.js';
import { SqliteVecVectorStore } from '../sqlite-vec-store.js';

export class SqliteConnections {
  private db: DB;
  /** Central DB file path (for ATTACH + backup during the split). */
  private readonly centralDbPath: string;
  /** Cached tsconfig aliases per project id. Populated lazily. */
  /** Tiered-hybrid split flags, read once at construction. */
  readonly pdbFlags: ProjectDbFlags;
  /** Per-project DB pool (tiered-hybrid split). Lazily opens project DBs. */
  private readonly projectPool: ProjectDbPool;
  /** Cache of the routing decision per project id (avoids a SELECT per call). */
  private readonly routeCache = new Map<number, boolean>();
  /** Short-TTL read cache for the main-thread-freezing hot reads (getStats,
   *  listProjects). Invalidated on the centralized write methods below. */
  /** Lazily-built per-project code-vector stores (R2 routing). Closed on evict. */
  private readonly codeVecStores = new Map<number, SqliteVecVectorStore>();
  /** This process's boot time (SQL datetime fmt) — the C3 purge soak gate: only
   *  purge a project whose split landed in a PRIOR session (db_split_at < this). */
  private bootedAt = '';

  constructor(dbPath: string) {
    this.centralDbPath = dbPath;
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('cache_size = 10000');
    this.db.pragma('foreign_keys = ON');
    applyTuningPragmas(this.db);
    // Schema must exist before migrations that ALTER it.
    initSchema(this.db);
    runMigrations(this.db);
    this.bootedAt = (this.db.prepare(`SELECT datetime('now') AS t`).get() as { t: string }).t;

    this.pdbFlags = projectDbFlags();
    this.projectPool = new ProjectDbPool({
      maxOpen: this.pdbFlags.maxOpen,
      idleTtlMs: this.pdbFlags.idleMs,
      resolve: (projectId) => ({ dbPath: this.resolveProjectDbPath(projectId) }),
    });
  }

  invalidateRoute(id: number) {
    this.routeCache.delete(id);
  }
  getSchemaVersion(): number {
    return getSchemaVersion(this.db);
  }
  /** better-sqlite3 handle for stores that need direct prepared-statement access. */
  raw(): DB {
    return this.db;
  }
  close(): void {
    this.projectPool.closeAll();
    this.db.close();
  }

  // ─── Tiered-hybrid per-project DB routing (plan §6/§7) ──────────────
  /** Are the split flags enabled at all? */
  get projectDbEnabled(): boolean {
    return this.pdbFlags.enabled;
  }

  /**
   * Resolve (and persist) a project's DB file path. Reads `projects.db_path`
   * first; computes + stamps it on first use. Used by the pool's resolver.
   */
  resolveProjectDbPath(projectId: number): string {
    const row = this.db.prepare('SELECT root_path, db_path FROM projects WHERE id = ?').get(projectId) as
      | { root_path?: string; db_path?: string }
      | undefined;
    if (row?.db_path) return row.db_path;
    const loc = resolveProjectDbLocation(projectId, row?.root_path, {
      forceFallback: this.pdbFlags.fallbackAll,
    });
    try {
      this.db.prepare('UPDATE projects SET db_path = ? WHERE id = ?').run(loc.dbPath, projectId);
    } catch {
      /* projects row may not exist yet (synthetic bootstrap) — non-fatal */
    }
    return loc.dbPath;
  }

  /**
   * Whether project-scoped INDEX reads/writes for this project should target
   * its own DB. False (→ central) unless the split is enabled AND the project
   * has finished migrating (`db_split_status='done'`). The user-memory sentinel
   * (id 0) and synthetic union projects always stay central.
   */
  useProjectDb(projectId: number): boolean {
    // Routing is a SEPARATE opt-in from the split/copy (plan §7 / P2b). Until the
    // full projectId-threading is complete + verified, the engine copies project
    // DBs but the app keeps reading/writing central (no bare-id breakage).
    if (!this.pdbFlags.enabled || !this.pdbFlags.route || projectId === 0) return false;
    const cached = this.routeCache.get(projectId);
    if (cached !== undefined) return cached;
    const row = this.db
      .prepare('SELECT db_split_status AS s, COALESCE(is_synthetic, 0) AS syn FROM projects WHERE id = ?')
      .get(projectId) as { s?: string; syn?: number } | undefined;
    const route = !!row && row.syn !== 1 && row.s === 'done';
    this.routeCache.set(projectId, route);
    return route;
  }

  /** Read a project's split status marker. */
  getProjectSplitStatus(projectId: number): string {
    const row = this.db.prepare('SELECT db_split_status AS s FROM projects WHERE id = ?').get(projectId) as
      | { s?: string }
      | undefined;
    return row?.s ?? 'pending';
  }

  /**
   * Routed handle for project-scoped INDEX tables (files/symbols/runs/costs/…).
   * Central when the split is off or the project hasn't migrated yet.
   *
   * NOTE (P2): the INDEX method bodies are NOT yet converted to call this — the
   * routing flip is the final attended step (see plan §7 / morning notes). This
   * seam exists and is unit-tested; flag-off behavior is unchanged regardless.
   */
  idx(projectId?: number): DB {
    if (projectId === undefined || !this.useProjectDb(projectId)) return this.db;
    const pdb = this.projectPool.get(projectId).raw();
    this.ensureProjectRow(projectId, pdb);
    return pdb;
  }

  /** Project ids whose project-DB `projects` row has been seeded this session. */
  private readonly seededRows = new Set<number>();

  /**
   * The project DB reuses the full schema, so `files.project_id REFERENCES
   * projects(id)` is enforced inside it — a freshly-opened project DB (brand-new
   * project, or post-clearProjectData) needs its own catalog row or every write
   * fails the FK. Seed it once per session from the central catalog.
   */
  private ensureProjectRow(projectId: number, pdb: DB): void {
    if (this.seededRows.has(projectId)) return;
    const p = projects.get(this.db, projectId);
    if (p) {
      pdb
        .prepare('INSERT OR IGNORE INTO projects (id, name, root_path, description) VALUES (?, ?, ?, ?)')
        .run(p.id, p.name, p.root_path, p.description ?? null);
    }
    this.seededRows.add(projectId);
  }

  /** Run `fn` in a transaction on the ROUTED handle for a project (index writes). */
  indexTransaction<T>(projectId: number, fn: () => T): T {
    // Reserve the writer before reading the file row so a second WAL writer cannot invalidate the snapshot.
    return this.idx(projectId).transaction(fn).immediate();
  }

  /**
   * Lazily migrate a project's INDEX tables into its own DB on first index
   * (plan §8). No-op unless the split + splitIndex flags are on and the project
   * is still 'pending'. Runs the crash-safe copy→verify→done state machine
   * against the project's `.mcp-indexer/index.db`; central is left intact
   * (purge deferred). Called from runStructuralIndex so it runs off the main
   * thread (indexer worker) or in the in-process executor alike.
   */
  ensureProjectSplit(projectId: number): SplitOutcome | null {
    if (!this.pdbFlags.enabled || !this.pdbFlags.splitIndex || projectId === 0) return null;
    let outcome: SplitOutcome | null = null;
    if (this.getProjectSplitStatus(projectId) !== 'done') {
      // Release any open handle on the file we may delete + recreate.
      this.projectPool.evict(projectId);
      outcome = splitProject({
        central: this.db,
        centralDbPath: this.centralDbPath,
        projectDbPath: this.resolveProjectDbPath(projectId),
        projectId,
        openFreshProjectDb: (path) => {
          const d = openRawProjectDb(path);
          initProjectSchema(d);
          return d;
        },
        classes: ['INDEX', 'FEATURE'],
        purgeMode: this.pdbFlags.purgeMode,
      });
      this.routeCache.delete(projectId);
    }
    // R2 — vectors split runs once the relational copy is 'done' (its OWN marker
    // + flag). Fire-and-forget + non-fatal: it must never block the index, and
    // code-vector routing stays on the central store until vectors_split_status
    // flips 'done' (else a relational-done/vectors-pending project would read an
    // empty per-project vectors.db and silently lose all code RAG).
    if (
      this.pdbFlags.vectors &&
      this.getProjectSplitStatus(projectId) === 'done' &&
      this.getVectorsSplitStatus(projectId) !== 'done'
    ) {
      void this.ensureProjectVectorsSplit(projectId).catch(() => {
        /* non-fatal */
      });
    }
    // C3 — reclaim central space: delete this project's INDEX rows from central
    // once it's 'done', soaked (split in a PRIOR session), and not yet purged.
    // Deferred by default (purgeMode); the one-time .bak is the rollback.
    // CRITICAL gate `useProjectDb`: routing MUST be live (route on + 'done') so
    // the app reads INDEX from the project DB — purging central INDEX while the
    // app still reads it (route off) would lose data. Non-fatal.
    if (
      this.pdbFlags.purgeMode === 'immediate' &&
      this.useProjectDb(projectId) &&
      this.shouldPurgeIndex(projectId)
    ) {
      try {
        purgeProjectIndex(this.db, projectId);
        this.db.prepare(`UPDATE projects SET db_purged_at = datetime('now') WHERE id = ?`).run(projectId);
      } catch {
        /* non-fatal — retried next open */
      }
    }
    return outcome;
  }

  /** C3 purge gate: project 'done', never purged, and split in a prior session
   *  (soak — db_split_at predates this boot, so it survived ≥1 restart). */
  private shouldPurgeIndex(projectId: number): boolean {
    const row = this.db
      .prepare(
        `SELECT db_split_status AS s, db_split_at AS at, db_purged_at AS purged
         FROM projects WHERE id = ?`,
      )
      .get(projectId) as { s?: string; at?: string; purged?: string } | undefined;
    return !!row && row.s === 'done' && !row.purged && !!row.at && row.at < this.bootedAt;
  }

  /** Read a project's vectors-split status marker (R2). */
  getVectorsSplitStatus(projectId: number): string {
    const row = this.db
      .prepare('SELECT vectors_split_status AS s FROM projects WHERE id = ?')
      .get(projectId) as { s?: string } | undefined;
    return row?.s ?? 'pending';
  }

  private setVectorsSplitStatus(projectId: number, status: string, err?: string | null): void {
    this.db
      .prepare(
        `UPDATE projects SET vectors_split_status = ?, vectors_split_at = datetime('now'),
              vectors_split_err = ? WHERE id = ?`,
      )
      .run(status, err ?? null, projectId);
  }

  /**
   * Copy a project's code+snapshot vectors into its own vectors.db (R2). Runs
   * only after the relational split is 'done'. Non-fatal: a 'pending' outcome
   * leaves routing on the central store and retries on the next index.
   */
  private async ensureProjectVectorsSplit(projectId: number): Promise<void> {
    if (this.getVectorsSplitStatus(projectId) === 'done') return;
    const project = projects.get(this.db, projectId);
    if (!project) return;
    const outcome = await splitProjectVectors({
      centralVectorsPath: centralVectorsPath(this.centralDbPath),
      projectVectorsPath: projectVectorsPath(this.resolveProjectDbPath(projectId)),
      projectName: project.name,
      trackedVectorIds: vectors.stats(this.idx(projectId), projectId).total,
    });
    this.setVectorsSplitStatus(
      projectId,
      outcome.status === 'done' ? 'done' : 'pending',
      outcome.reason ?? null,
    );
  }

  /**
   * The vector store a project's CODE + snapshot vectors should read/write (R2
   * routing flip). Returns `central` UNCHANGED unless the vectors split is on,
   * the project has migrated (vectors_split_status='done'), AND the backend is
   * the embedded sqlite-vec store (remote backends isolate by namespace, so a
   * per-file split is meaningless). Flag-off / non-migrated / remote → `central`
   * (byte-identical to today). All consumers (HybridSearch, embed-executor,
   * SnapshotService) hold `db`, so the per-project routing decision + the open
   * connection cache + eviction live HERE, with no per-consumer wiring.
   *
   * Search and write MUST both route through this for a migrated project — else
   * re-embeds land in central while reads hit the per-project store (stale).
   */
  codeVectorStoreFor(projectId: number, central: VectorStore | null): VectorStore | null {
    if (!this.pdbFlags.vectors || central === null) return central;
    if (!this.useProjectDb(projectId)) return central;
    if (this.getVectorsSplitStatus(projectId) !== 'done') return central;
    if (!(central instanceof SqliteVecVectorStore)) return central; // remote backend
    let store = this.codeVecStores.get(projectId);
    if (!store) {
      store = new SqliteVecVectorStore({ path: projectVectorsPath(this.resolveProjectDbPath(projectId)) });
      this.codeVecStores.set(projectId, store);
    }
    return store;
  }
  /**
   * Run `fn` (synchronous) inside one SQLite transaction. Inner
   * `db.transaction` calls (files.upsert, symbols.upsert, …) become
   * savepoints, so composite persists commit or roll back as a unit.
   */
}
