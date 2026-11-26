import { config as loadDotenv } from 'dotenv';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { ProjectDbFlags } from '../interfaces/config.js';
// Env precedence: real shell env > ./.env (cwd) > ~/.code-context/.env (global).
// dotenv never overrides an already-set key, so earlier loads win. The global
// file is the stable home for credentials (AWS, API keys) since the CLI is run
// from anywhere — e.g. drop CODE_CONTEXT_ANALYSIS + AWS_* there once.
// `quiet` is essential: in `serve` mode stdout is the MCP channel, so dotenv's
// v17 "injected env" tips must never be printed there.
loadDotenv({ quiet: true });

{
  const dir = process.env.MCP_DATA_DIR?.trim()
    ? resolve(process.env.MCP_DATA_DIR.trim())
    : join(homedir(), '.code-context');
  loadDotenv({ path: join(dir, '.env'), quiet: true });
}

/**
 * Canonical MCP data directory — holds `index.db`, `exports/`, and
 * host-scaffolded projects (`projects/`). Single source of truth so the
 * various features stop re-joining `~/.code-context` independently.
 * Overridable with `MCP_DATA_DIR`.
 */
export function mcpDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.MCP_DATA_DIR?.trim();
  return override ? resolve(override) : join(homedir(), '.code-context');
}

const envBool = (env: NodeJS.ProcessEnv, name: string): boolean => {
  const v = env[name]?.trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
};

const envIntOr = (env: NodeJS.ProcessEnv, name: string, fallback: number): number => {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function projectDbFlags(env: NodeJS.ProcessEnv = process.env): ProjectDbFlags {
  const enabled = envBool(env, 'MCP_PROJECT_DB');
  const on = (name: string): boolean => enabled && envBool(env, name);
  // On unless explicitly disabled — for flags that default ON when the split is
  // enabled (C2 trim). Kill-switch: set to 0/false/off/no.
  const offValues = new Set(['0', 'false', 'off', 'no']);
  const onByDefault = (name: string): boolean =>
    enabled && !offValues.has(env[name]?.trim().toLowerCase() ?? '');
  return {
    enabled,
    newProjects: on('MCP_PROJECT_DB_NEW'),
    splitIndex: on('MCP_PROJECT_DB_SPLIT'),
    splitSessions: on('MCP_PROJECT_DB_SPLIT_SESSIONS'),
    route: on('MCP_PROJECT_DB_ROUTE'),
    vectors: on('MCP_PROJECT_DB_VECTORS'),
    crossRead: on('MCP_PROJECT_DB_XREAD'),
    trim: onByDefault('MCP_PROJECT_DB_TRIM'),
    eagerMigrate: on('MCP_PROJECT_DB_EAGER_MIGRATE'),
    fallbackAll: envBool(env, 'MCP_PROJECT_DB_FALLBACK_ALL'),
    purgeMode: env.MCP_DB_SPLIT_PURGE?.trim() === 'immediate' ? 'immediate' : 'defer',
    maxOpen: envIntOr(env, 'MCP_PROJECT_DB_MAX_OPEN', 8),
    idleMs: envIntOr(env, 'MCP_PROJECT_DB_IDLE_MS', 60_000),
  };
}
