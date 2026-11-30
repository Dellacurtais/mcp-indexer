import type { IndexWorkspaceActions } from '../../../../application/ports/interfaces/index-workspace.js';
import type { IndexOpts } from './interfaces/index-cmd.js';
import { indexOutput } from './utils/index-output.js';

export async function runIndex(index: IndexWorkspaceActions, root: string, opts: IndexOpts) {
  const stop = new AbortController();
  const onSignal = () => stop.abort();
  if (opts.watch) {
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
  }
  try {
    await index.execute(
      root,
      { noEmbeddings: opts.noEmbeddings, signal: opts.watch ? stop.signal : undefined },
      indexOutput(),
    );
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
  }
}
