import { InvalidProjectInput } from '../../domain/projects/invalid-project-input.js';
import type { ProjectActions, ProjectDirectories, ProjectRepository } from '../ports/interfaces/projects.js';

export class ManageProjects implements ProjectActions {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly directories: ProjectDirectories,
  ) {}

  list() {
    return this.projects.list();
  }

  status(idOrRoot: number | string) {
    return this.projects.status(idOrRoot);
  }

  register(path?: string) {
    if (!path?.trim()) throw new InvalidProjectInput('rootPath required');
    return this.projects.register(this.directories.resolve(path.trim()));
  }
}
