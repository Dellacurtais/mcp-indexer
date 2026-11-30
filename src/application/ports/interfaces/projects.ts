import type {
  ProjectDirectory,
  ProjectIdentity,
  ProjectRegistration,
  ProjectStatus,
  ProjectSummary,
} from '../../../domain/projects/interfaces/catalog.js';

export interface ProjectRepository {
  list(): ProjectSummary[];
  find(id: number): ProjectIdentity | undefined;
  register(directory: ProjectDirectory): ProjectRegistration;
  status(idOrRoot: number | string): ProjectStatus | undefined;
}

export interface ProjectDirectories {
  resolve(input: string): ProjectDirectory;
}

export interface ProjectActions {
  list(): ProjectSummary[];
  status(id: number | string): ProjectStatus | undefined;
  register(path?: string): ProjectRegistration;
}
