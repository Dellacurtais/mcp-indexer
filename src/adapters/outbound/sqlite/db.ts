import type {
  ContextSnapshot,
  CostSummary,
  DBFile,
  DBFileDependency,
  DBFileDependent,
  DBSymbol,
  DBSymbolReference,
  DBSymbolRelation,
  LLMSymbol,
  Project,
  ProjectStats,
  RunKind,
  SnapshotCategory,
} from '../../../domain/code/interfaces/index.js';
import type { VectorStore } from '../vector-stores/factory.js';
import { SqliteConnections } from './connections/sqlite-connections.js';
import { LIST_CACHE_TTL_MS, STATS_CACHE_TTL_MS } from './constants/db.js';
import * as costs from './db/costs.js';
import * as deps from './db/dependencies.js';
import * as embeddings from './db/embeddings.js';
import * as exploreRuns from './db/explore-runs.js';
import * as fileContents from './db/file-contents.js';
import * as filesStructural from './db/files-structural.js';
import * as files from './db/files.js';
import * as maintenance from './db/maintenance.js';
import { loadTsconfigPathAliases } from './db/path-resolver.js';
import * as projects from './db/projects.js';
import { ReadCache } from './db/read-cache.js';
import * as runs from './db/runs.js';
import * as snapshots from './db/snapshots.js';
import * as stats from './db/stats.js';
import * as symbolRelations from './db/symbol-relations.js';
import * as symbols from './db/symbols.js';
import { type PathAlias } from './db/types.js';
import * as vectors from './db/vectors.js';
import { resolveProjectDbLocation } from './project-db/index.js';
import { publishedCoverage } from './utils/semantic-coverage.js';

export class CodeIndexDB {
  private readonly connections: SqliteConnections;
  private readonly aliasCache = new Map<number, PathAlias[]>();
  private readonly readCache = new ReadCache();
  constructor(dbPath: string) {
    this.connections = new SqliteConnections(dbPath);
  }
  private get db() {
    return this.connections.raw();
  }
  private idx(id?: number) {
    return this.connections.idx(id);
  }
  raw() {
    return this.db;
  }
  close() {
    this.connections.close();
  }
  getSchemaVersion() {
    return this.connections.getSchemaVersion();
  }
  indexTransaction<T>(projectId: number, fn: () => T) {
    return this.connections.indexTransaction(projectId, fn);
  }
  ensureProjectSplit(id: number) {
    return this.connections.ensureProjectSplit(id);
  }
  codeVectorStoreFor(id: number, central: VectorStore | null) {
    return this.connections.codeVectorStoreFor(id, central);
  }
  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn).immediate();
  }

  // ─── Projects ───────────────────────────────────────────────────
  createProject(name: string, rootPath: string, description?: string): Project {
    const project = projects.create(this.db, name, rootPath, description);
    // Tiered-hybrid: stamp the resolved project DB path so it's stable even if
    // the root later moves. A brand-new project has no central data to migrate,
    // so when the split is enabled it is born already-migrated ('done').
    if (this.connections.pdbFlags.enabled) {
      try {
        const loc = resolveProjectDbLocation(project.id, rootPath, {
          forceFallback: this.connections.pdbFlags.fallbackAll,
        });
        const status = this.connections.pdbFlags.newProjects ? 'done' : 'pending';
        this.db
          .prepare('UPDATE projects SET db_path = ?, db_split_status = ? WHERE id = ?')
          .run(loc.dbPath, status, project.id);
        this.connections.invalidateRoute(project.id);
      } catch {
        /* non-fatal: stamping is best-effort */
      }
    }
    this.readCache.invalidateKey('projects:list');
    return project;
  }
  getProject(id: number): Project | undefined {
    // The central `projects` row already carries node_version/runner_shell/
    // runtime_versions; the upstream per-project `project_runtime_config` overlay
    // table is not in the baseline, so we skip it (avoids a guaranteed-failing
    // "no such table" query on a hot path).
    return projects.get(this.db, id);
  }
  getProjectByName(name: string): Project | undefined {
    return projects.getByName(this.db, name);
  }
  getProjectByPath(rootPath: string): Project | undefined {
    return projects.getByPath(this.db, rootPath);
  }
  listProjects(): Project[] {
    return this.readCache.get('projects:list', LIST_CACHE_TTL_MS, () => projects.list(this.db));
  }
  setProjectSummary(id: number, summary: string): void {
    projects.setSummary(this.db, id, summary);
  }
  updateProject(id: number, updates: Parameters<typeof projects.update>[2]): void {
    // Runtime/shell config (node_version/runtime_versions/runner_shell/
    // package_managers) lives in the routed `project_runtime_config` table
    // (migrations 168/169) so it travels with the project folder; the rest
    // stays on the central `projects` row. package_managers has NO central
    // column, so it MUST be destructured out (projects.update writes raw keys).
    const { node_version, runtime_versions, runner_shell, package_managers, ...rest } = updates;
    const cfg: Record<string, string | null> = {};
    if ('node_version' in updates) cfg.node_version = node_version ?? null;
    if ('runtime_versions' in updates) cfg.runtime_versions = runtime_versions ?? null;
    if ('runner_shell' in updates) cfg.runner_shell = runner_shell ?? null;
    if ('package_managers' in updates) cfg.package_managers = package_managers ?? null;
    if (Object.keys(cfg).length > 0) this.writeRuntimeConfig(id, cfg);
    if (Object.keys(rest).length > 0) projects.update(this.db, id, rest);
    // Counts/name/config changed → drop this project's cached stats + the list.
    this.readCache.invalidateProject(id);
    this.readCache.invalidateKey('projects:list');
  }

  /** Upsert the runtime/shell config row in the routed DB for a project. */
  private writeRuntimeConfig(id: number, cfg: Record<string, string | null>): void {
    const routed = this.idx(id);
    if (routed !== this.db) {
      // Routed project's FIRST write: SEED the per-project row from the central
      // row (the mig-168 backfill or pre-split value) so a PARTIAL update never
      // silently NULLs the sibling fields — once the per-project row exists, the
      // overlay reads it wholesale and skips the central fallback.
      const has = routed.prepare('SELECT 1 FROM project_runtime_config WHERE project_id = ?').get(id);
      if (!has) {
        const c = this.db
          .prepare(
            'SELECT node_version, runtime_versions, runner_shell, package_managers FROM project_runtime_config WHERE project_id = ?',
          )
          .get(id) as
          | {
              node_version: string | null;
              runtime_versions: string | null;
              runner_shell: string | null;
              package_managers: string | null;
            }
          | undefined;
        routed
          .prepare(
            'INSERT OR IGNORE INTO project_runtime_config (project_id, node_version, runtime_versions, runner_shell, package_managers) VALUES (?, ?, ?, ?, ?)',
          )
          .run(
            id,
            c?.node_version ?? null,
            c?.runtime_versions ?? null,
            c?.runner_shell ?? null,
            c?.package_managers ?? null,
          );
      }
    } else {
      routed.prepare('INSERT OR IGNORE INTO project_runtime_config (project_id) VALUES (?)').run(id);
    }
    const cols = Object.keys(cfg);
    const sets = cols.map((c) => `${c} = ?`).join(', ');
    routed
      .prepare(`UPDATE project_runtime_config SET ${sets} WHERE project_id = ?`)
      .run(...cols.map((c) => cfg[c]), id);
  }
  getFile(projectId: number, path: string): DBFile | undefined {
    return files.get(this.idx(projectId), projectId, path);
  }
  getFileById(id: number, projectId?: number): DBFile | undefined {
    return files.getById(this.idx(projectId), id);
  }
  getFileByPath(projectId: number, path: string): DBFile | undefined {
    return files.get(this.idx(projectId), projectId, path);
  }
  listFiles(projectId: number, language?: string): DBFile[] {
    return files.list(this.idx(projectId), projectId, language);
  }
  listFileScanMeta(projectId: number): files.FileScanMeta[] {
    return files.listScanMeta(this.idx(projectId), projectId);
  }
  touchFileMtime(projectId: number, path: string, mtimeMs: number): void {
    files.touchMtime(this.idx(projectId), projectId, path, mtimeMs);
  }
  deleteFile(projectId: number, path: string): void {
    files.del(this.idx(projectId), projectId, path);
  }
  searchFiles(
    projectId: number,
    query: string,
    limit: number = 20,
    opts?: { languages?: string[]; excludeLanguages?: string[] },
  ): DBFile[] {
    return files.search(this.idx(projectId), projectId, query, limit, opts);
  }

  // ─── Structural layer (migration 139/140) ───────────────────────
  /** Partial upsert that NEVER touches the semantic columns — see files-structural.ts. */
  upsertFileStructural(
    projectId: number,
    data: filesStructural.UpsertStructuralData,
  ): { fileId: number; created: boolean } {
    return filesStructural.upsertStructural(this.idx(projectId), projectId, data);
  }
  setFileSemantic(
    projectId: number,
    path: string,
    data: { summary: string; concepts: string[]; layer: string; contentHash: string },
  ): void {
    filesStructural.setFileSemantic(this.idx(projectId), projectId, path, data);
  }
  listEnrichTargets(projectId: number, limit: number): filesStructural.EnrichTarget[] {
    return filesStructural.listEnrichTargets(this.idx(projectId), projectId, limit);
  }
  countSemanticStale(projectId: number): number {
    return filesStructural.countSemanticStale(this.idx(projectId), projectId);
  }
  upsertFileContent(fileId: number, content: string, sizeBytes?: number, projectId?: number): boolean {
    return fileContents.upsertContent(this.idx(projectId), fileId, content, sizeBytes);
  }
  searchFileContents(projectId: number, match: string, limit?: number): fileContents.ContentMatch[] {
    return fileContents.searchContent(this.idx(projectId), projectId, match, limit);
  }
  missingContentFiles(projectId: number, limit?: number): Array<{ id: number; path: string }> {
    return fileContents.missingContentFiles(this.idx(projectId), projectId, limit);
  }

  // ─── Symbols ────────────────────────────────────────────────────
  upsertSymbols(projectId: number, fileId: number, filePath: string, syms: LLMSymbol[]): void {
    symbols.upsert(this.idx(projectId), projectId, fileId, filePath, syms);
  }
  getSymbolById(id: number, projectId?: number): DBSymbol | undefined {
    return symbols.getById(this.idx(projectId), id);
  }
  getSymbolsByFile(projectId: number, filePath: string): DBSymbol[] {
    return symbols.getByFile(this.idx(projectId), projectId, filePath);
  }
  findSymbolByName(projectId: number, name: string, opts?: symbols.FindSymbolOptions): DBSymbol | undefined {
    return symbols.findByName(this.idx(projectId), projectId, name, opts);
  }
  findSymbolsByName(projectId: number, name: string, opts?: symbols.FindSymbolsOptions): DBSymbol[] {
    return symbols.findManyByName(this.idx(projectId), projectId, name, opts);
  }
  getClassMembers(parentName: string, projectId: number): DBSymbol[] {
    return symbols.classMembers(this.idx(projectId), parentName, projectId);
  }
  searchSymbols(projectId: number, query: string, limit: number = 20): DBSymbol[] {
    return symbols.search(this.idx(projectId), projectId, query, limit);
  }
  listSymbolsByKind(projectId: number, kind: string, limit: number = 50): DBSymbol[] {
    return symbols.listByKind(this.idx(projectId), projectId, kind, limit);
  }

  // ─── Symbol References & Relations ──────────────────────────────
  upsertSymbolReferences(
    projectId: number,
    fileId: number,
    filePath: string,
    references: symbolRelations.SymbolReferenceInput[],
  ): void {
    symbolRelations.upsertReferences(this.idx(projectId), projectId, fileId, filePath, references);
  }
  getSymbolCallers(projectId: number, symbolName: string): DBSymbolReference[] {
    return symbolRelations.getCallers(this.idx(projectId), projectId, symbolName);
  }
  getSymbolRelations(symbolId: number, projectId?: number): DBSymbolRelation[] {
    return symbolRelations.getRelations(this.idx(projectId), symbolId);
  }
  getImplementors(projectId: number, interfaceName: string): DBSymbol[] {
    return symbolRelations.getImplementors(this.idx(projectId), projectId, interfaceName);
  }
  getSymbolHierarchy(projectId: number, symbolName: string): symbolRelations.SymbolHierarchy {
    return symbolRelations.getHierarchy(this.idx(projectId), projectId, symbolName);
  }
  traceSymbolUsage(
    projectId: number,
    symbolName: string,
    maxDepth: number = 3,
  ): symbolRelations.UsageTraceResult {
    return symbolRelations.traceUsage(this.idx(projectId), projectId, symbolName, maxDepth);
  }

  // ─── Runs ───────────────────────────────────────────────────────
  // Index-run provenance + stats stay CENTRAL (faithful run history; FK parent
  // of `costs`). The `projectId` params are kept for call-site compatibility but
  // routing is intentionally central.
  startRun(projectId: number, provider?: string, model?: string, kind?: RunKind): number {
    return runs.start(this.db, projectId, provider, model, kind);
  }
  finishRun(runId: number, data: runs.FinishRunData, _projectId?: number): void {
    runs.finish(this.db, runId, data);
  }
  listSnapshots(projectId: number, category?: SnapshotCategory): ContextSnapshot[] {
    return snapshots.list(this.db, projectId, category);
  }

  // ─── Costs ──────────────────────────────────────────────────────
  // TELEMETRY/STATS stay CENTRAL (not per-project) so platform-wide usage
  // statistics remain faithful — `costs` is small, FK-linked to `runs`, and not
  // the write-contention source (that's files/symbols/embeddings). See plan §4.
  insertCost(data: costs.InsertCostData): void {
    costs.insert(this.db, data);
  }
  getCostSummary(projectId: number, since?: string): CostSummary {
    return costs.projectSummary(this.db, projectId, since);
  }

  // ─── Explorer runs (agent_explore telemetry) ────────────────────
  // CENTRAL, like costs/runs. One row per agent_explore run (incl. failures).
  insertExploreRun(data: exploreRuns.InsertExploreRunData): number {
    return exploreRuns.insert(this.db, data);
  }
  getExploreRun(id: number): exploreRuns.ExploreRunRow | undefined {
    return exploreRuns.get(this.db, id);
  }
  listExploreRuns(projectId: number, limit = 50): exploreRuns.ExploreRunListRow[] {
    return exploreRuns.listByProject(this.db, projectId, limit);
  }
  deleteVectorIdsByFile(projectId: number, filePath: string): string[] {
    return vectors.delByFile(this.idx(projectId), projectId, filePath);
  }
  getVectorIdStats(projectId: number): { total: number; byType: Record<string, number> } {
    return vectors.stats(this.idx(projectId), projectId);
  }
  enqueuePendingVectorDeletes(rows: vectors.PendingDeleteInput[]): number {
    return vectors.enqueuePendingDeletes(this.db, rows);
  }
  getEmbeddingCoverage(projectId: number): embeddings.EmbeddingCoverage {
    const catalog = this.idx(projectId);
    return publishedCoverage(this.db, catalog, projectId, embeddings.coverage(catalog, projectId));
  }

  // ─── Stats & Architecture ───────────────────────────────────────
  /**
   * Project stats (file/symbol counts, languages, sizes). The full scan is
   * 50-200ms on a large project and runs SYNCHRONOUSLY on the main thread, so
   * the dashboard path is served from a short-TTL cache to stop it freezing
   * every screen on open. `{ fresh: true }` bypasses + refreshes the cache —
   * REQUIRED for the indexer, which feeds this result straight into the
   * denormalized `projects.file_count` write (a stale read would persist a
   * wrong count). Display/guard callers use the default cached path.
   */
  getStats(projectId: number, opts?: { fresh?: boolean }): ProjectStats {
    const key = `stats:${projectId}`;
    const compute = (): ProjectStats =>
      stats.projectStats(this.idx(projectId), this.db, projectId, this.getProject(projectId));
    if (opts?.fresh) {
      const value = compute();
      this.readCache.set(key, value);
      return value;
    }
    return this.readCache.get(key, STATS_CACHE_TTL_MS, compute);
  }
  listConcepts(projectId: number): Array<{ concept: string; count: number }> {
    return stats.listConcepts(this.idx(projectId), projectId);
  }
  getFilesByConcept(projectId: number, concept: string): DBFile[] {
    return stats.getFilesByConcept(this.idx(projectId), projectId, concept);
  }

  // ─── Dependencies ───────────────────────────────────────────────
  upsertFileDependencies(
    projectId: number,
    sourceFileId: number,
    sourceFilePath: string,
    internalDeps: string[],
    externalDeps: string[],
  ): void {
    deps.upsert(
      this.idx(projectId),
      projectId,
      sourceFileId,
      sourceFilePath,
      internalDeps,
      externalDeps,
      this.getAliases(projectId),
    );
  }
  getDependencies(fileId: number, projectId?: number): DBFileDependency[] {
    return deps.getDependencies(this.idx(projectId), fileId);
  }
  getDependents(projectId: number, fileId: number): DBFileDependent[] {
    return deps.getDependents(this.idx(projectId), projectId, fileId);
  }
  getCircularDeps(projectId: number): Array<{ path_a: string; path_b: string }> {
    return deps.getCircular(this.idx(projectId), projectId);
  }
  getTopHubs(projectId: number, limit: number): Array<{ path: string; dependents: number }> {
    return deps.getTopHubs(this.idx(projectId), projectId, limit);
  }
  resolveUnresolvedDeps(projectId: number): number {
    return deps.resolveUnresolved(this.idx(projectId), projectId, this.getAliases(projectId));
  }
  getFileIndegrees(projectId: number): Map<string, number> {
    return maintenance.getFileIndegrees(this.idx(projectId), projectId);
  }

  private getAliases(projectId: number): PathAlias[] {
    const cached = this.aliasCache.get(projectId);
    if (cached) return cached;
    const project = this.getProject(projectId);
    const aliases = project ? loadTsconfigPathAliases(project.root_path) : [];
    this.aliasCache.set(projectId, aliases);
    return aliases;
  }
}
export type { UnionProjectLink } from './interfaces/db.js';
