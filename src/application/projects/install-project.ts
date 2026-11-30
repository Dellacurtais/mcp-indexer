import type { ProjectDirectories } from '../ports/interfaces/projects.js';
import type { InstallActions, InstallOpts, ProjectScaffold } from '../ports/interfaces/installation.js';
import type { IndexObserver, IndexWorkspaceActions } from '../ports/interfaces/index-workspace.js';
export class InstallProject implements InstallActions {
  constructor(
    private readonly dirs: ProjectDirectories,
    private readonly files: ProjectScaffold,
    private readonly index: IndexWorkspaceActions,
  ) {}
  async execute(input: string, opts: InstallOpts, log: (message: string) => void, observer: IndexObserver) {
    const { root } = this.dirs.resolve(input);
    const serveEntry = this.files.write(root, opts, log);
    if (opts.index) {
      log('');
      log('indexing (first run downloads the local embedding model ~100MB) …');
      await this.index.execute(root, {}, observer);
    }
    return { root, serveEntry };
  }
}
