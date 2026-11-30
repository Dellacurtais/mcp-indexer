import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type {
  TerminalActions,
  TerminalStart,
  TerminalWrite,
} from '../../../application/ports/interfaces/terminal.js';
import type { NodePtyModule, NodePtyProcess, SessionRecord } from './interfaces/session.js';
import {
  nowMs,
  errMsg,
  appendOutput,
  drainPending,
  clampYield,
  clampMaxChars,
  resolveWorkdir,
  describeResult,
  cleanEnv,
  writeToSession,
  awaitYield,
  formatAgeMs,
} from './utils/terminal-output.js';
import {
  DEFAULT_EXEC_YIELD_MS,
  DEFAULT_WRITE_YIELD_MS,
  MAX_OPEN_SESSIONS,
  SESSION_TTL_MS,
} from '../../../domain/terminal/constants/sessions.js';
export class TerminalSessions implements TerminalActions {
  private readonly sessions = new Map<string, SessionRecord>();
  private cachedPty: NodePtyModule | null | undefined;
  private async loadNodePty(): Promise<NodePtyModule | null> {
    if (this.cachedPty !== undefined) return this.cachedPty;
    try {
      const specifier = 'node-pty';
      this.cachedPty = (await import(/* @vite-ignore */ specifier)) as NodePtyModule;
    } catch {
      this.cachedPty = null;
    }
    return this.cachedPty;
  }

  private reapIdleSessions(): void {
    const cutoff = nowMs() - SESSION_TTL_MS;
    for (const rec of this.sessions.values()) {
      if (rec.lastTouchMs < cutoff) rec.dispose('idle-ttl');
    }
  }

  private enforceMaxOpen(): void {
    if (this.sessions.size <= MAX_OPEN_SESSIONS) return;
    const byIdle = (): SessionRecord[] =>
      [...this.sessions.values()].sort((a, b) => a.lastTouchMs - b.lastTouchMs);
    for (const rec of byIdle()) {
      if (this.sessions.size <= MAX_OPEN_SESSIONS) break;
      if (rec.status === 'exited') rec.dispose('max-open-evict-exited');
    }
    while (this.sessions.size > MAX_OPEN_SESSIONS) {
      const oldest = byIdle()[0];
      if (!oldest) break;
      oldest.dispose('max-open-evict-running');
    }
  }

  private async spawnSession(opts: {
    cmd: string;
    cwd: string;
    mode: 'pipe' | 'pty';
    cols: number;
    rows: number;
    maxChars: number;
  }): Promise<SessionRecord> {
    const env = cleanEnv();
    const id = randomUUID().slice(0, 8);
    const isWindows = process.platform === 'win32';
    let proc: ChildProcess | NodePtyProcess;
    let resolveExit!: () => void;
    const exitedPromise = new Promise<void>((res) => {
      resolveExit = res;
    });

    if (opts.mode === 'pty') {
      const pty = await this.loadNodePty();
      if (!pty) {
        throw new Error(
          'exec_command(tty=true) needs node-pty.\n  Install:  npm install node-pty\n' +
            '  Or call again with tty=false (default) — pipe mode works for most REPLs.',
        );
      }
      const isElectron = !!process.versions.electron;
      proc = pty.spawn(
        isWindows ? 'cmd.exe' : '/bin/sh',
        isWindows ? ['/d', '/s', '/c', opts.cmd] : ['-c', opts.cmd],
        {
          name: 'xterm-color',
          cols: opts.cols,
          rows: opts.rows,
          cwd: opts.cwd,
          env,
          ...(isWindows && isElectron ? { useConpty: false } : {}),
        },
      );
    } else {
      proc = nodeSpawn(
        isWindows ? 'cmd.exe' : '/bin/sh',
        isWindows ? ['/d', '/s', '/c', opts.cmd] : ['-c', opts.cmd],
        { cwd: opts.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] },
      );
    }

    const rec: SessionRecord = {
      id,
      cmd: opts.cmd,
      cwd: opts.cwd,
      mode: opts.mode,
      proc,
      status: 'running',
      exitCode: null,
      pending: '',
      truncated: false,
      startedAtMs: nowMs(),
      lastTouchMs: nowMs(),
      exitedPromise,
      markExited: (code) => {
        rec.status = 'exited';
        rec.exitCode = code;
        resolveExit();
      },
      dispose: () => {
        try {
          if (opts.mode === 'pty') (proc as NodePtyProcess).kill();
          else (proc as ChildProcess).kill('SIGTERM');
        } catch {
          /* ignore */
        }
        if (rec.status === 'running') rec.markExited(null);
        this.sessions.delete(id);
      },
    };

    if (opts.mode === 'pty') {
      const p = proc as NodePtyProcess;
      p.onData((data) => appendOutput(rec, data, opts.maxChars));
      p.onExit(({ exitCode }) => rec.markExited(exitCode));
    } else {
      const c = proc as ChildProcess;
      c.stdout?.on('data', (chunk: Buffer | string) => appendOutput(rec, chunk.toString(), opts.maxChars));
      c.stderr?.on('data', (chunk: Buffer | string) => appendOutput(rec, chunk.toString(), opts.maxChars));
      c.on('exit', (code, signal) => rec.markExited(code ?? (signal ? -1 : null)));
      c.on('error', (e) => {
        appendOutput(rec, `\n[spawn-error] ${e.message}\n`, opts.maxChars);
        rec.markExited(-1);
      });
    }

    this.sessions.set(id, rec);
    this.enforceMaxOpen();
    return rec;
  }

  private snapshotLines(): string {
    const now = nowMs();
    const snap = [...this.sessions.values()].sort((a, b) => a.startedAtMs - b.startedAtMs);
    if (snap.length === 0) return '';
    return snap
      .map((s) => {
        const cmd = s.cmd.length > 60 ? s.cmd.slice(0, 57) + '...' : s.cmd;
        return `${s.id} | ${s.status} | ${s.mode} | age ${formatAgeMs(now - s.startedAtMs)} | idle ${formatAgeMs(now - s.lastTouchMs)} | ${cmd}`;
      })
      .join('\n');
  }

  disposeAllSessions(): void {
    for (const rec of this.sessions.values()) rec.dispose('shutdown');
    this.sessions.clear();
  }

  async start(root: string, args: TerminalStart) {
    this.reapIdleSessions();
    const cmd = String(args.cmd ?? '').trim();
    if (!cmd) return 'exec_command: cmd cannot be empty';
    let cwd: string;
    try {
      cwd = resolveWorkdir(root, args.workdir);
    } catch (e) {
      return `exec_command: ${errMsg(e)}`;
    }
    const mode: 'pipe' | 'pty' = args.tty === true ? 'pty' : 'pipe';
    const yieldMs = clampYield(args.yield_time_ms, DEFAULT_EXEC_YIELD_MS);
    const maxChars = clampMaxChars(args.max_output_tokens);
    const cols = typeof args.cols === 'number' && Number.isFinite(args.cols) ? (args.cols as number) : 120;
    const rows = typeof args.rows === 'number' && Number.isFinite(args.rows) ? (args.rows as number) : 30;

    let rec: SessionRecord;
    try {
      rec = await this.spawnSession({ cmd, cwd, mode, cols, rows, maxChars });
    } catch (e) {
      return `exec_command: spawn failed — ${errMsg(e)}`;
    }
    await awaitYield(rec, yieldMs);
    rec.lastTouchMs = nowMs();
    const drained = drainPending(rec);
    if (rec.status === 'exited') this.sessions.delete(rec.id);
    return describeResult(rec, drained);
  }

  async write(args: TerminalWrite) {
    this.reapIdleSessions();
    const id = String(args.session_id ?? '').trim();
    if (!id) return 'write_stdin: session_id is required';
    const rec = this.sessions.get(id);
    if (!rec) {
      const active = this.snapshotLines();
      return (
        `write_stdin: session '${id}' is not active (exited / reaped / never existed). ` +
        `A session that exited cannot be reopened — spawn a fresh one with exec_command.\n` +
        (active ? `Active sessions:\n${active}` : '(no active sessions)')
      );
    }
    const chars = typeof args.chars === 'string' ? args.chars : '';
    const yieldMs = clampYield(args.yield_time_ms, DEFAULT_WRITE_YIELD_MS);
    if (chars && rec.status === 'running') {
      try {
        writeToSession(rec, chars);
      } catch (e) {
        return `write_stdin: write failed — ${errMsg(e)}`;
      }
    }
    await awaitYield(rec, yieldMs);
    rec.lastTouchMs = nowMs();
    const drained = drainPending(rec);
    if (rec.status === 'exited') this.sessions.delete(rec.id);
    return describeResult(rec, drained);
  }

  list() {
    this.reapIdleSessions();
    const lines = this.snapshotLines();
    if (!lines) return '(no active sessions; spawn one with exec_command first)';
    return 'Active sessions:\n<id> | <status> | <mode> | <age> | <idle> | <cmd>\n' + lines;
  }
}
