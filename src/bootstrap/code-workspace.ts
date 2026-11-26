import type { ProfileModelCache } from '../adapters/outbound/models/profile-model-cache.js';
import type { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import type { ProviderStore } from '../adapters/outbound/sqlite/provider-store.js';
import { ProjectRefreshes } from '../application/indexing/project-refreshes.js';
import type { ProjectIdentity } from '../domain/projects/interfaces/catalog.js';
import type { CodeRuntime } from './code-runtime.js';
import type { OpenedProject } from './interfaces/workspace.js';

export class CodeWorkspace implements OpenedProject {
  readonly refreshes: ProjectRefreshes;
  private closing?: Promise<void>;

  constructor(
    readonly db: CodeIndexDB,
    readonly project: ProjectIdentity,
    readonly providerStore: ProviderStore,
    readonly runtime: CodeRuntime,
    readonly embeddingsOn: boolean,
    private readonly modelCache?: ProfileModelCache,
  ) {
    this.refreshes = new ProjectRefreshes(runtime.index);
  }

  close() {
    return (this.closing ??= this.release());
  }

  private async release() {
    try {
      await this.refreshes.close();
      await this.modelCache?.dispose();
    } finally {
      this.db.close();
    }
  }
}
