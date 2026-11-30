import type { ProjectIdentity, ProjectRegistration } from '../../../domain/projects/interfaces/catalog.js';
export interface ReindexProjects {
  register(path: string): ProjectRegistration;
  countFiles(projectId: number): number;
}
export interface ReindexActions {
  start(
    path?: string,
    projectName?: string,
  ): { project: ProjectIdentity; status: 'busy' | 'started'; files: number };
}
