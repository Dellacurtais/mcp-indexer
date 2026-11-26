import type {
  CodeSearchEngine,
  ProjectSearchSession,
} from '../../../application/ports/interfaces/project-search.js';
import type { CodeQueryOptions } from '../../../application/ports/interfaces/code-corpus.js';
import type { ProjectIdentity } from '../../../domain/projects/interfaces/catalog.js';
import type { CodeIndexDB } from './db.js';

export class SqliteProjectSearchSession implements ProjectSearchSession {
  constructor(
    private readonly db: CodeIndexDB,
    private readonly project: Pick<ProjectIdentity, 'id' | 'name'>,
    private readonly engine: CodeSearchEngine,
  ) {}
  get name() {
    return this.project.name;
  }
  get fileCount() {
    return this.db.getStats(this.project.id).file_count ?? 0;
  }
  search(query: string, options: CodeQueryOptions) {
    return this.engine.search(this.project.id, this.name, query, options);
  }
}
