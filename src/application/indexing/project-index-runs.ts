import type {
  ProjectIndexingActions,
  IndexProcess,
  StartIndexResult,
} from '../ports/interfaces/project-indexing.js';
import type { ProjectRepository } from '../ports/interfaces/projects.js';
import { COMPLETED_RUN_RETENTION_MS } from './constants/runs.js';
import { ProjectIndexRun } from './project-index-run.js';

export class ProjectIndexRuns implements ProjectIndexingActions {
  private readonly active = new Set<number>();
  private readonly runs = new Map<string, ProjectIndexRun>();

  constructor(
    private readonly projects: Pick<ProjectRepository, 'find'>,
    private readonly indexer: IndexProcess,
    private readonly createId: () => string,
  ) {}

  start(projectId: number, noEmbeddings = false): StartIndexResult {
    const project = this.projects.find(projectId);
    if (!project) return { status: 'unknown' };
    if (this.active.has(projectId)) return { status: 'busy' };
    const runId = 'run_' + this.createId();
    const run = new ProjectIndexRun(projectId);
    this.active.add(projectId);
    this.runs.set(runId, run);
    try {
      this.indexer.start(project.root_path, noEmbeddings, (event) => {
        if (run.completed) return;
        run.publish(event);
        if (run.completed) {
          this.active.delete(projectId);
          setTimeout(() => this.runs.delete(runId), COMPLETED_RUN_RETENTION_MS).unref();
        }
      });
    } catch (error) {
      this.active.delete(projectId);
      this.runs.delete(runId);
      throw error;
    }
    return { status: 'started', runId };
  }

  events(projectId: number, runId: string) {
    const run = this.runs.get(runId);
    if (run?.projectId === projectId) return run;
  }
}
