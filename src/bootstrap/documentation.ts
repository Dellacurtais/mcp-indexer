import type { WithCollections } from '../application/ports/interfaces/collections.js';
import { ProfileModelCache } from '../adapters/outbound/models/profile-model-cache.js';
import { ProfileModels } from '../adapters/outbound/models/profile-models.js';
import type { ModelPort } from '../application/ports/interfaces/semantic-index.js';
import type { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import { ManageCollections } from '../application/documentation/manage-collections.js';
import { createProjectServices } from './project-services.js';
import { RagRuntime } from './rag.js';
import { openDb } from './workspace.js';

export async function withRag<T>(
  operation: (app: RagRuntime, db: CodeIndexDB) => T | Promise<T>,
  models?: ModelPort,
) {
  const { db } = openDb();
  const cache = models ? undefined : new ProfileModelCache();
  try {
    return await operation(new RagRuntime(db, models ?? new ProfileModels(cache)), db);
  } finally {
    try {
      await cache?.dispose();
    } finally {
      db.close();
    }
  }
}

export function collectionWorkspace(useRag: typeof withRag = withRag): WithCollections {
  return (work) =>
    useRag((rag, db) =>
      work({
        documents: rag.documents,
        generations: rag.semantic.store,
        projects: createProjectServices((read) => read(db)).projects,
        transaction: (operation) => db.transaction(operation),
        add: rag.add,
        configure: rag.configure,
        ingest: rag.ingest,
        query: rag.query,
      }),
    );
}

export function createCollectionServices(maxHits?: number, useRag: typeof withRag = withRag) {
  return new ManageCollections(collectionWorkspace(useRag), maxHits);
}
