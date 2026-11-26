import type { IndexObserver } from '../../../../../application/ports/interfaces/index-workspace.js';
import { log } from '../../../utils/stderr.js';
export function indexOutput(): IndexObserver {
  return {
    started: (name, path) => log(`indexing ${name} (${path}) …`),
    embedded: (done, total) => log(`embedded ${done}/${total}`),
    indexed: (files, embeddings) => log(`indexed ${files} files; ${embeddings} new embeddings`),
    watching: () => log('watching for changes (Ctrl+C to stop) …'),
  };
}
