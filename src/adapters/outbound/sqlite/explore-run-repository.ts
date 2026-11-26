import type { ExploreRunRepository } from '../../../application/ports/interfaces/explorer.js';
import type { WithIndexDatabase } from './interfaces/index-database.js';

export class SqliteExploreRunRepository implements ExploreRunRepository {
  constructor(private readonly withDatabase: WithIndexDatabase) {}

  list(projectId: number, limit: number) {
    return this.withDatabase((db) => db.listExploreRuns(projectId, limit));
  }

  find(id: number) {
    return this.withDatabase((db) => db.getExploreRun(id));
  }
}
