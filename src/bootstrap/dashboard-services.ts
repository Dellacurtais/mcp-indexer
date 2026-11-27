import { randomUUID } from 'node:crypto';
import { CliIndexProcess } from '../adapters/outbound/indexing/cli-index-process.js';
import { SqliteExploreRunRepository } from '../adapters/outbound/sqlite/explore-run-repository.js';
import { ConfigureProjectProfile } from '../application/code/configure-project-profile.js';
import { SearchProject } from '../application/code/search-project.js';
import { DASHBOARD_COLLECTION_SEARCH_LIMIT } from '../application/documentation/constants/search-limits.js';
import { BrowseExploreRuns } from '../application/explorer/browse-explore-runs.js';
import { ProjectIndexRuns } from '../application/indexing/project-index-runs.js';
import { createProjectServices } from './project-services.js';
import { DashboardModelSessions } from './dashboard-model-sessions.js';
import { collectionWorkspace, createCollectionServices, withRag } from './documentation.js';
import { packageRoot } from './utils/package-root.js';
import { withIndexDatabase } from './utils/with-index-database.js';
import { withProjectSearch } from './utils/with-project-search.js';

export function createDashboardServices() {
  const sessions = new DashboardModelSessions();
  const { directories, repository, projects } = createProjectServices();
  return {
    projects,
    profiles: new ConfigureProjectProfile(collectionWorkspace()),
    indexing: new ProjectIndexRuns(repository, new CliIndexProcess(packageRoot(import.meta.url)), randomUUID),
    search: new SearchProject(repository, directories, (root, work) =>
      sessions.use((models) => withProjectSearch(root, work, models)),
    ),
    collections: createCollectionServices(DASHBOARD_COLLECTION_SEARCH_LIMIT, (work) =>
      sessions.use((models) => withRag(work, models)),
    ),
    close: () => sessions.close(),
    explorer: new BrowseExploreRuns(new SqliteExploreRunRepository(withIndexDatabase)),
  };
}
