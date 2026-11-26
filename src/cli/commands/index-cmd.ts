/**
 * `index <root>` — build (or refresh) the index for a project: structural
 * (tree-sitter + FTS) plus local ONNX embeddings. Foreground, with progress.
 * Re-runnable (incremental via content/semantic hashes). With `--watch` it stays
 * alive and keeps the index fresh incrementally.
 */
import { disposeIndexerProcessResources } from '@ctx/indexer/bootstrap/dispose.js';
import { resolveRoot, openProject, startIncrementalWatch, log } from './shared.js';

export interface IndexOpts {
  noEmbeddings?: boolean;
  watch?: boolean;
}

export async function runIndex(rootArg: string | undefined, opts: IndexOpts): Promise<void> {
  const root = resolveRoot(rootArg ?? process.cwd());
  const opened = openProject(root, opts);

  log(`indexing ${opened.project.name} (${root}) …`);
  const result = await opened.ctx.runtime.index(opened.project.id, root, opened.embeddingsOn, (done,total)=>log('embedded '+done+'/'+total));
  log('indexed '+result.files+' files; '+(result.semantic?.embedded??0)+' new embeddings');

  if (opts.watch) {
    startIncrementalWatch(opened, root);
    log('watching for changes (Ctrl+C to stop) …');
    const shutdown = async (): Promise<void> => {
      try {
        await disposeIndexerProcessResources();
      } catch {
        /* ignore */
      }
      opened.db.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    await new Promise<never>(() => {});
  } else {
    try {
      await disposeIndexerProcessResources();
    } catch {
      /* ignore */
    }
    opened.db.close();
  }
}
