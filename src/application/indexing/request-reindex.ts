import { servedProject } from '../../domain/projects/utils/served-project.js';
import type { ProjectIndexingActions } from '../ports/interfaces/project-indexing.js';
import type { ProjectIdentity } from '../../domain/projects/interfaces/catalog.js';
import type { ReindexActions, ReindexProjects } from '../ports/interfaces/reindex.js';

export class RequestReindex implements ReindexActions {
  constructor(
    private readonly current: ProjectIdentity,
    private readonly projects: ReindexProjects,
    private readonly runs: ProjectIndexingActions,
    private readonly noEmbeddings: boolean,
  ) {}
  start(path?: string, projectName?: string) {
    const explicit =
      path?.trim() || (projectName && /[\\/]|^[a-z]:/i.test(projectName) ? projectName : undefined);
    const project = explicit
      ? this.projects.register(explicit).project
      : servedProject(this.current, projectName);
    const result = this.runs.start(project.id, this.noEmbeddings);
    if (result.status === 'unknown') throw Error('Project not found');
    return { project, status: result.status, files: this.projects.countFiles(project.id) };
  }
}
