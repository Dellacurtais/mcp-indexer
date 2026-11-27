import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CODEX_BINARY_ENV,
  CODEX_CLIENT,
  CODEX_CONFIG_OVERRIDES,
  CODEX_ENV_KEYS,
  CODEX_HOME_DIRECTORY,
  CODEX_WORKSPACE_DIRECTORY,
} from './constants/codex.js';
import { CodexRpc } from './codex-rpc.js';

export class CodexProcess {
  private readonly home: string;
  readonly cwd: string;

  constructor(
    dataDirectory: string,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.home = join(dataDirectory, CODEX_HOME_DIRECTORY);
    this.cwd = join(dataDirectory, CODEX_WORKSPACE_DIRECTORY);
  }

  async open(): Promise<CodexRpc> {
    mkdirSync(this.home, { recursive: true, mode: 0o700 });
    mkdirSync(this.cwd, { recursive: true, mode: 0o700 });
    const env: NodeJS.ProcessEnv = { CODEX_HOME: this.home };
    const inherited = new Map(Object.entries(this.env).map(([key, value]) => [key.toUpperCase(), value]));
    for (const key of CODEX_ENV_KEYS) {
      const value = inherited.get(key);
      if (value !== undefined) env[key] = value;
    }
    const child = spawn(
      this.env[CODEX_BINARY_ENV]?.trim() || 'codex',
      ['app-server', '--listen', 'stdio://', ...CODEX_CONFIG_OVERRIDES.flatMap((setting) => ['-c', setting])],
      { cwd: this.cwd, env, stdio: 'pipe', windowsHide: true },
    );
    const rpc = new CodexRpc(child);
    try {
      await rpc.request('initialize', { clientInfo: CODEX_CLIENT });
      rpc.notify('initialized');
      return rpc;
    } catch (error) {
      await rpc.close();
      throw error;
    }
  }
}
