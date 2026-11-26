import type { ExploreRunRepository, ExplorerActions } from '../ports/interfaces/explorer.js';
import { DEFAULT_HISTORY_LIMIT, MAX_HISTORY_LIMIT } from './constants/history.js';

export class BrowseExploreRuns implements ExplorerActions {
  constructor(private readonly runs: ExploreRunRepository) {}

  list(projectId: number, limit = DEFAULT_HISTORY_LIMIT) {
    return this.runs.list(projectId, Math.max(1, Math.min(limit, MAX_HISTORY_LIMIT)));
  }

  find(id: number) {
    return this.runs.find(id);
  }
}
