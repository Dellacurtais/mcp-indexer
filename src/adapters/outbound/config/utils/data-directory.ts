import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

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
