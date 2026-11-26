import { disposeIndexerProcessResources } from '../../../../bootstrap/indexing/dispose.js';
import { log, openProject, resolveRoot, startIncrementalWatch } from '../../../../bootstrap/workspace.js';
import type { IndexOpts } from './interfaces/index-cmd.js';

export async function runIndex(rootArg: string | undefined, opts: IndexOpts): Promise<void> {
  const root = resolveRoot(rootArg ?? process.cwd());
  const opened = openProject(root, opts);

  log(`indexing ${opened.project.name} (${root}) …`);
  const result = await opened.ctx.runtime.index(opened.project.id, root, opened.embeddingsOn, (done, total) =>
    log('embedded ' + done + '/' + total),
  );
  log('indexed ' + result.files + ' files; ' + (result.semantic?.embedded ?? 0) + ' new embeddings');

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
export type { IndexOpts } from './interfaces/index-cmd.js';
