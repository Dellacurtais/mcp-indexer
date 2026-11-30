import { randomUUID } from 'node:crypto';
import { ProjectIndexRuns } from '../../application/indexing/project-index-runs.js';
import { RequestReindex } from '../../application/indexing/request-reindex.js';
import { createProjectServices } from '../project-services.js';
import type { OpenedProject } from '../interfaces/workspace.js';
import { log } from '../workspace.js';
export function reindexService(workspace: OpenedProject) {
  const { db, project, refreshes, embeddingsOn } = workspace;
  const { projects, repository } = createProjectServices((op) => op(db));
  const runs = new ProjectIndexRuns(
    repository,
    {
      start(root, noEmbeddings, publish) {
        const target = db.getProjectByPath(root);
        if (!target) throw Error('Project not found');
        void refreshes.refresh(target.id, root, !noEmbeddings).then(
          () => publish({ type: 'done', ok: true, code: 0, message: 'indexing complete' }),
          (error) => {
            log('reindex error: ' + String(error));
            publish({ type: 'done', ok: false, code: null, message: String(error) });
          },
        );
      },
    },
    randomUUID,
  );
  return new RequestReindex(
    project,
    { register: (path) => projects.register(path), countFiles: (id) => db.getStats(id).file_count },
    runs,
    !embeddingsOn,
  );
}
