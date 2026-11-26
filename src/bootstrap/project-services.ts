import { LocalProjectDirectory } from '../adapters/outbound/filesystem/local-project-directory.js';
import type { WithIndexDatabase } from '../adapters/outbound/sqlite/interfaces/index-database.js';
import { SqliteProjectRepository } from '../adapters/outbound/sqlite/project-repository.js';
import { ManageProjects } from '../application/projects/manage-projects.js';
import { withIndexDatabase } from './utils/with-index-database.js';

export function createProjectServices(withDatabase: WithIndexDatabase = withIndexDatabase) {
  const directories = new LocalProjectDirectory();
  const repository = new SqliteProjectRepository(withDatabase);
  return { directories, repository, projects: new ManageProjects(repository, directories) };
}
