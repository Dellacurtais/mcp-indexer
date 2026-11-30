import type { ModelPort } from '../../application/ports/interfaces/semantic-index.js';
import { SqliteProjectSearchSession } from '../../adapters/outbound/sqlite/project-search-session.js';
import type { ProjectSearchSession } from '../../application/ports/interfaces/project-search.js';
import { openProject } from '../workspace.js';

export async function withProjectSearch<T>(
  root: string,
  work: (session: ProjectSearchSession) => Promise<T>,
  models?: ModelPort,
): Promise<T> {
  const workspace = openProject(root, { models });
  try {
    return await work(
      new SqliteProjectSearchSession(workspace.db, workspace.project, workspace.runtime.search),
    );
  } finally {
    await workspace.close();
  }
}
