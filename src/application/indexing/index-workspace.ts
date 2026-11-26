import type {
  IndexObserver,
  IndexWorkspaceActions,
  WorkspaceIndex,
} from '../ports/interfaces/index-workspace.js';

export class IndexWorkspace implements IndexWorkspaceActions {
  constructor(private readonly open: (root: string, noEmbeddings: boolean) => WorkspaceIndex) {}

  async execute(
    root: string,
    options: { noEmbeddings?: boolean; signal?: AbortSignal },
    observer: IndexObserver,
  ) {
    const workspace = this.open(root, options.noEmbeddings ?? false);
    let watcher: ReturnType<WorkspaceIndex['watch']> | undefined;
    try {
      observer.started(workspace.name, workspace.root);
      const result = await workspace.refresh(observer.embedded);
      observer.indexed(result.files, result.semantic?.embedded ?? 0);
      const signal = options.signal;
      if (signal && !signal.aborted) {
        watcher = workspace.watch();
        observer.watching();
        if (!signal.aborted)
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => resolve(), { once: true }),
          );
      }
    } finally {
      try {
        await watcher?.stopAll();
      } finally {
        await workspace.close();
      }
    }
  }
}
