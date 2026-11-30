import { IndexWorkspace } from '../../application/indexing/index-workspace.js';
import type { OpenedProject } from '../interfaces/workspace.js';
import { openProject, resolveRoot, startIncrementalWatch } from '../workspace.js';
import { disposeSharedExtractor } from '../../adapters/outbound/code-index/incremental.js';

export async function closeIndexWorkspace(workspace: OpenedProject) {
  try {
    await workspace.close();
  } finally {
    await disposeSharedExtractor();
  }
}

export function createWorkspaceIndex() {
  return new IndexWorkspace((input, noEmbeddings) => {
    const root = resolveRoot(input);
    const opened = openProject(root, { noEmbeddings });
    return {
      name: opened.project.name,
      root,
      refresh: (progress) => opened.refreshes.refresh(opened.project.id, root, opened.embeddingsOn, progress),
      watch: () => startIncrementalWatch(opened, root),
      close: () => closeIndexWorkspace(opened),
    };
  });
}
