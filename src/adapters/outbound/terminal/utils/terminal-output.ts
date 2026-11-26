import { isAbsolute, relative as relativePath, resolve as resolvePath } from 'node:path';
import type { NodePtyProcess, SessionRecord } from '../interfaces/session.js';
import type { ChildProcess } from 'node:child_process';
import {
  MAX_YIELD_MS,
  DEFAULT_MAX_OUTPUT_CHARS,
  HARD_MAX_OUTPUT_CHARS,
} from '../../../../domain/terminal/constants/sessions.js';
export const nowMs = (): number => Date.now();

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function appendOutput(rec: SessionRecord, chunk: string, maxChars: number): void {
  if (!chunk) return;
  rec.pending += chunk;
  if (rec.pending.length > maxChars) {
    rec.pending = rec.pending.slice(rec.pending.length - maxChars);
    rec.truncated = true;
  }
}

export function drainPending(rec: SessionRecord): { output: string; truncated: boolean } {
  const output = rec.pending;
  const truncated = rec.truncated;
  rec.pending = '';
  rec.truncated = false;
  return { output, truncated };
}

export const clampYield = (raw: unknown, fallback: number): number => {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  return Math.min(Math.max(0, n), MAX_YIELD_MS);
};

export const clampMaxChars = (raw: unknown): number => {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : DEFAULT_MAX_OUTPUT_CHARS;
  return Math.min(Math.max(1_000, n), HARD_MAX_OUTPUT_CHARS);
};

export function resolveWorkdir(root: string, raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0) return root;
  const abs = isAbsolute(raw) ? raw : resolvePath(root, raw);
  const rel = relativePath(root, abs);
  if (rel === '') return abs;
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('workdir must be inside the project root');
  }
  return abs;
}

export function describeResult(rec: SessionRecord, drained: { output: string; truncated: boolean }): string {
  const header = [
    `session_id=${rec.id}`,
    `status=${rec.status}`,
    rec.status === 'exited' ? `exit=${rec.exitCode ?? 'signal'}` : null,
    drained.truncated ? 'output_truncated=true' : null,
  ]
    .filter(Boolean)
    .join(' ');
  return `${header}\n\n${drained.output || '(no new output)'}`;
}

export function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.NODE_OPTIONS;
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.MCP_DEV_HTTP;
  return env;
}

export function writeToSession(rec: SessionRecord, chars: string): void {
  if (!chars) return;
  if (rec.mode === 'pty') {
    (rec.proc as NodePtyProcess).write(chars);
  } else {
    const stdin = (rec.proc as ChildProcess).stdin;
    if (stdin && !stdin.destroyed) stdin.write(chars);
  }
}

export async function awaitYield(rec: SessionRecord, yieldMs: number): Promise<void> {
  if (yieldMs <= 0) return;
  await Promise.race([rec.exitedPromise, new Promise<void>((res) => setTimeout(res, yieldMs))]);
}

export function formatAgeMs(ms: number): string {
  if (ms < 1_000) return `${ms}ms`;
  const s = Math.floor(ms / 1_000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h}h` : `${h}h${m % 60}m`;
}
