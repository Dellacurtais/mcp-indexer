import type { ModelPort } from '../../application/ports/interfaces/semantic-index.js';
import type { ProjectRefreshes } from '../../application/indexing/project-refreshes.js';
import type { ProjectIdentity } from '../../domain/projects/interfaces/catalog.js';
import type { ProviderStore } from '../../adapters/outbound/sqlite/provider-store.js';
import type { CodeRuntime } from '../code-runtime.js';
import type { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';

export interface ProjectOpenOptions {
  noEmbeddings?: boolean;
  models?: ModelPort;
}

export interface OpenedProject {
  db: CodeIndexDB;
  project: ProjectIdentity;
  providerStore: ProviderStore;
  runtime: CodeRuntime;
  refreshes: ProjectRefreshes;
  close(): Promise<void>;
  embeddingsOn: boolean;
}
