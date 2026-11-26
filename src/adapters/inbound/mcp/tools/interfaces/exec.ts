import { type ChildProcess } from 'node:child_process';

export type Status = 'running' | 'exited';

export interface NodePtyModule {
  spawn: (
    file: string,
    args: string[] | string,
    options: {
      name?: string;
      cols?: number;
      rows?: number;
      cwd?: string;
      env?: NodeJS.ProcessEnv;
      useConpty?: boolean;
    },
  ) => NodePtyProcess;
}

export interface NodePtyProcess {
  onData(cb: (data: string) => void): void;
  onExit(cb: (e: { exitCode: number; signal?: number }) => void): void;
  write(data: string): void;
  kill(signal?: string): void;
}

export interface SessionRecord {
  id: string;
  cmd: string;
  cwd: string;
  mode: 'pipe' | 'pty';
  proc: ChildProcess | NodePtyProcess;
  status: Status;
  exitCode: number | null;
  pending: string;
  truncated: boolean;
  startedAtMs: number;
  lastTouchMs: number;
  exitedPromise: Promise<void>;
  markExited: (code: number | null) => void;
  dispose: (reason: string) => void;
}
