import { LocalProjectDirectory } from '../adapters/outbound/filesystem/local-project-directory.js';
import { SqliteProjectRepository } from '../adapters/outbound/sqlite/project-repository.js';
import path from 'node:path';
import { ProfileModelCache } from '../adapters/outbound/models/profile-model-cache.js';
import { ProfileModels } from '../adapters/outbound/models/profile-models.js';
import { CodeWorkspace } from './code-workspace.js';
import { loadConfig, type IndexerConfig } from '../adapters/outbound/config/config.js';
import { FileWatcherService } from '../adapters/outbound/filesystem/watcher.js';
import { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import { CodeRuntime } from './code-runtime.js';
import { createAndSeedProviderStore } from './indexing/provider-store.js';
import type { OpenedProject, ProjectOpenOptions } from './interfaces/workspace.js';
import { seedLocalDefaults } from './seed.js';

export function log(msg: string): void {
  // stderr only — stdout is the MCP channel in serve mode.
  process.stderr.write(`[code-context] ${msg}\n`);
}

/** Resolve and validate a project root — refuse home / drive-root / missing. */
export function resolveRoot(rootArg: string): string {
  return new LocalProjectDirectory().resolve(rootArg).root;
}

/** Open just the index DB (no seed / no search bundle) — for read-only status/list. */
export function openDb(): { config: IndexerConfig; db: CodeIndexDB } {
  const config = loadConfig();
  return { config, db: new CodeIndexDB(config.dbPath) };
}

/** Open the DB, register the project, seed offline defaults, build the search bundle. */
export function openProject(root: string, opts: ProjectOpenOptions): OpenedProject {
  const config = loadConfig();
  const db = new CodeIndexDB(config.dbPath);
  try {
    const { project } = new SqliteProjectRepository((work) => work(db)).register({
      root,
      name: path.basename(root),
    });
    const providerStore = createAndSeedProviderStore(db);
    const embeddingsOn = !opts.noEmbeddings;
    if (embeddingsOn) seedLocalDefaults(db);
    const cache = opts.models ? undefined : new ProfileModelCache();
    const runtime = new CodeRuntime(db, providerStore, embeddingsOn, opts.models ?? new ProfileModels(cache));
    return new CodeWorkspace(db, project, providerStore, runtime, embeddingsOn, cache);
  } catch (error) {
    db.close();
    throw error;
  }
}

/**
 * Incremental watcher: on a debounced batch of changes, re-run the structural
 * pass (only changed files are reprocessed via semantic_hash) and backfill
 * embeddings for the deltas. The watcher itself is hardened in watcher.ts so an
 * unwatchable path never crashes the process.
 */
export function startIncrementalWatch(opened: OpenedProject, root: string): FileWatcherService {
  const { project, refreshes, embeddingsOn } = opened;
  const watcher = new FileWatcherService();
  watcher.startWatching(
    project.id,
    { rootPath: root, debounce: 1500 },
    {
      onFileChanged: async () => {
        try {
          await refreshes.refresh(project.id, root, embeddingsOn);
        } catch (e) {
          log(`reindex error: ${e instanceof Error ? e.message : String(e)}`);
        }
      },
    },
  );
  return watcher;
}
export type { OpenedProject } from './interfaces/workspace.js';
