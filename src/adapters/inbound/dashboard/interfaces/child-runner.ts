import { type ChildProcess } from 'node:child_process';

export type ProgressEvent =
  | { type: 'progress'; phase: string; current?: number; total?: number }
  | { type: 'log'; line: string }
  | { type: 'done'; ok: boolean; code: number | null; message: string };

export interface RunningIndex {
  runId: string;
  child: ChildProcess;
}
