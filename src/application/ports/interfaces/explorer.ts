import type { ExploreRunDetail, ExploreRunSummary } from '../../../domain/explorer/interfaces/run.js';

export interface ExploreRunRepository {
  list(projectId: number, limit: number): ExploreRunSummary[];
  find(id: number): ExploreRunDetail | undefined;
}

export interface ExplorerActions {
  list(projectId: number, limit?: number): ExploreRunSummary[];
  find(id: number): ExploreRunDetail | undefined;
}
