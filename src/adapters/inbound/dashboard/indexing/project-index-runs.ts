import { randomUUID } from 'node:crypto';
import { COMPLETED_RUN_RETENTION_MS } from './constants/stream.js';
import type { IndexProcess } from './interfaces/index-process.js';
import { ProjectIndexRun } from './project-index-run.js';

export class ProjectIndexRuns {
  private readonly active = new Set<number>();
  private readonly runs = new Map<string, ProjectIndexRun>();

  constructor(private readonly indexer: IndexProcess) {}

  start(projectId: number, root: string, noEmbeddings: boolean): string | undefined {
    if (this.active.has(projectId)) return;
    const id = 'run_' + randomUUID();
    const run = new ProjectIndexRun(projectId);
    this.active.add(projectId);
    this.runs.set(id, run);
    try {
      this.indexer.start(root, noEmbeddings, (event) => {
        if (run.completed) return;
        run.publish(event);
        if (run.completed) {
          this.active.delete(projectId);
          setTimeout(() => this.runs.delete(id), COMPLETED_RUN_RETENTION_MS).unref();
        }
      });
    } catch (error) {
      this.active.delete(projectId);
      this.runs.delete(id);
      throw error;
    }
    return id;
  }

  stream(projectId: number, runId: string, signal: AbortSignal): Response | undefined {
    const run = this.runs.get(runId);
    if (run?.projectId === projectId) return run.stream(signal);
  }
}
