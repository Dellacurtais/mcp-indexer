import type { ProjectProfileActions } from '../../../../../application/ports/interfaces/project-profile.js';
import type { ProjectActions } from '../../../../../application/ports/interfaces/projects.js';
import type { ProjectSearchActions } from '../../../../../application/ports/interfaces/project-search.js';
import type { ProjectIndexingActions } from '../../../../../application/ports/interfaces/project-indexing.js';
import type { CollectionActions } from '../../../../../application/ports/interfaces/collections.js';
import type { ExplorerActions } from '../../../../../application/ports/interfaces/explorer.js';

export interface DashboardServices {
  close?(): Promise<void>;
  projects: ProjectActions;
  profiles: ProjectProfileActions;
  indexing: ProjectIndexingActions;
  search: ProjectSearchActions;
  collections: CollectionActions;
  explorer: ExplorerActions;
}
