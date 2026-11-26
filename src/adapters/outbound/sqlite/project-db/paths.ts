import { accessSync, constants as FS, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { mcpDataDir } from '../../config/config.js';
import { PROJECT_DB_DIRNAME, PROJECT_DB_FILENAME, PROJECT_VECTORS_FILENAME } from './constants/paths.js';
import type { ProjectDbLocation, ResolveOpts } from './interfaces/paths.js';
export { PROJECT_DB_DIRNAME, PROJECT_DB_FILENAME, PROJECT_VECTORS_FILENAME } from './constants/paths.js';
export type { ProjectDbLocation, ResolveOpts } from './interfaces/paths.js';

/** Stable per-id fallback directory under the central data dir. */
export function centralFallbackDir(projectId: number, env: NodeJS.ProcessEnv = process.env): string {
  return join(mcpDataDir(env), 'projects-db', `p${projectId}`);
}

function locationIn(dir: string, isFallback: boolean): ProjectDbLocation {
  return {
    dir,
    dbPath: join(dir, PROJECT_DB_FILENAME),
    vectorsPath: join(dir, PROJECT_VECTORS_FILENAME),
    isFallback,
  };
}

/** Cheap one-shot writability probe; any failure → use the fallback. */
function isWritable(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, FS.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Compute the DB location for a project. Pure-ish: it may `mkdir` the candidate
 * directory while probing, but never writes data. Persist the result to
 * `projects.db_path` and prefer that on subsequent opens.
 */
export function resolveProjectDbLocation(
  projectId: number,
  rootPath: string | null | undefined,
  opts: ResolveOpts = {},
): ProjectDbLocation {
  const env = opts.env ?? process.env;
  const forceAll = (env.MCP_PROJECT_DB_FALLBACK_ALL ?? '').trim() === '1';
  const fallback = (): ProjectDbLocation => locationIn(centralFallbackDir(projectId, env), true);

  // No real root → always fallback (sentinel id 0, synthetic unions).
  if (opts.forceFallback || forceAll || projectId === 0 || !rootPath || !rootPath.trim()) {
    return fallback();
  }

  const dir = join(rootPath, PROJECT_DB_DIRNAME);
  return isWritable(dir) ? locationIn(dir, false) : fallback();
}
