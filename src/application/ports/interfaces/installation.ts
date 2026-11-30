import type { IndexObserver } from './index-workspace.js';
export interface InstallOpts {
  force?: boolean;
  agents?: boolean;
  mcp?: boolean;
  index?: boolean;
}

export interface ProjectScaffold {
  write(root: string, options: InstallOpts, log: (message: string) => void): string;
}
export interface InstallActions {
  execute(
    input: string,
    options: InstallOpts,
    log: (message: string) => void,
    observer: IndexObserver,
  ): Promise<{ root: string; serveEntry: string }>;
}
