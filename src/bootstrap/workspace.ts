import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ToolContext } from '../adapters/inbound/mcp/interfaces/context.js';
import { loadConfig, type IndexerConfig } from '../adapters/outbound/config/config.js';
import { FileWatcherService } from '../adapters/outbound/filesystem/watcher.js';
import { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import { CodeRuntime } from './code-runtime.js';
import { createAndSeedProviderStore } from './indexing/provider-store.js';
import type { OpenedProject } from './interfaces/workspace.js';
import { seedLocalDefaults } from './seed.js';

export function log(msg: string): void {
  // stderr only — stdout is the MCP channel in serve mode.
  process.stderr.write(`[code-context] ${msg}\n`);
}

/**
 * Strip absolute paths / scope / product tokens from a tool error before it is
 * returned to the client (defense-in-depth for the anonymization goal). Full
 * detail is logged to stderr.
 */
export function scrubError(msg: string): string {
  return (
    msg
      // Windows absolute paths (C:\Users\… / D:\MCP\…).
      .replace(/[A-Za-z]:[\\/][^\s"']*/g, '<path>')
      // POSIX ABSOLUTE paths under known system/home roots only — NOT relative paths.
      // The old `/(?:\/[\w.@-]+){2,}/` also matched a caller's relative `src/a/b.ts`
      // (echoed in "file not found" errors), mangling it to "src<path>".
      .replace(/\/(?:Users|home|root|var|tmp|opt|mnt|private|etc|usr)\/[^\s"')]*/g, '<path>')
      .replace(/@(?:mcp|ctx)\/[\w/-]+/gi, '<module>')
      .replace(/mcp-code-indexer|codestudio/gi, 'code-context')
  );
}

/** Resolve and validate a project root — refuse home / drive-root / missing. */
export function resolveRoot(rootArg: string): string {
  const root = path.resolve(rootArg);
  const home = path.resolve(os.homedir());
  const driveRoot = path.resolve(path.parse(root).root || '/');
  if (root === home) {
    throw new Error(`refusing to use your home directory (${root}) — pass an explicit project path`);
  }
  if (root === driveRoot) {
    throw new Error(`refusing to use a filesystem root (${root}) — pass an explicit project path`);
  }
  if (!fs.existsSync(root)) throw new Error(`path does not exist: ${root}`);
  if (!fs.statSync(root).isDirectory()) throw new Error(`not a directory: ${root}`);
  return root;
}

/** Open just the index DB (no seed / no search bundle) — for read-only status/list. */
export function openDb(): { config: IndexerConfig; db: CodeIndexDB } {
  const config = loadConfig();
  return { config, db: new CodeIndexDB(config.dbPath) };
}

/** Open the DB, register the project, seed offline defaults, build the search bundle. */
export function openProject(root: string, opts: { noEmbeddings?: boolean }): OpenedProject {
  const config = loadConfig();
  const db = new CodeIndexDB(config.dbPath);
  const project = db.getProjectByPath(root) ?? db.createProject(path.basename(root), root);
  const providerStore = createAndSeedProviderStore(config.dbPath);
  const embeddingsOn = !opts.noEmbeddings;
  if (embeddingsOn) seedLocalDefaults(db);
  const runtime = new CodeRuntime(db, providerStore, embeddingsOn);
  const ctx: ToolContext = {
    config,
    db,
    providerStore,
    runtime,
    projectId: project.id,
    embeddingsOn,
    hybridSearch: runtime.search,
  };
  return { db, project: { id: project.id, name: project.name }, ctx, embeddingsOn };
}

/**
 * Incremental watcher: on a debounced batch of changes, re-run the structural
 * pass (only changed files are reprocessed via semantic_hash) and backfill
 * embeddings for the deltas. The watcher itself is hardened in watcher.ts so an
 * unwatchable path never crashes the process.
 */
export function startIncrementalWatch(opened: OpenedProject, root: string): FileWatcherService {
  const { db, project, ctx, embeddingsOn } = opened;
  const watcher = new FileWatcherService();
  watcher.startWatching(
    project.id,
    { rootPath: root, debounce: 1500 },
    {
      onFileChanged: async () => {
        try {
          await ctx.runtime.index(project.id, root, embeddingsOn);
        } catch (e) {
          log(`reindex error: ${e instanceof Error ? e.message : String(e)}`);
        }
      },
    },
  );
  return watcher;
}
export type { OpenedProject } from './interfaces/workspace.js';
