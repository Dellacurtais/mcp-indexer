import { DEFAULT_BUSY_TIMEOUT_MS, DEFAULT_MMAP_BYTES } from './constants/pragmas.js';
import type { PragmaRunner, TuningPragmaOptions } from './interfaces/pragmas.js';

const envInt = (name: string): number | null => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function applyTuningPragmas(db: PragmaRunner, opts?: TuningPragmaOptions): void {
  const busyTimeoutMs =
    opts?.busyTimeoutMs ?? envInt('MCP_SQLITE_BUSY_TIMEOUT_MS') ?? DEFAULT_BUSY_TIMEOUT_MS;
  const envMmapMb = envInt('MCP_SQLITE_MMAP_MB');
  const mmapBytes = opts?.mmapBytes ?? (envMmapMb !== null ? envMmapMb * 1024 * 1024 : DEFAULT_MMAP_BYTES);

  db.pragma(`busy_timeout = ${busyTimeoutMs}`);
  db.pragma('temp_store = MEMORY');
  db.pragma(`mmap_size = ${mmapBytes}`);
}
export type { TuningPragmaOptions } from './interfaces/pragmas.js';
