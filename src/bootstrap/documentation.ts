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
  try {
    return await operation(new RagRuntime(db, models), db);
  } finally {
    db.close();
  }
}

function projectsFor(db: CodeIndexDB) {
  return createProjectServices((read) => read(db)).projects;
}

export function createCollectionServices(maxHits?: number, useRag: typeof withRag = withRag) {
  return new ManageCollections(
    (work) =>
      useRag((rag, db) =>
        work({
          documents: rag.documents,
          generations: rag.semantic.store,
          projects: projectsFor(db),
          transaction: (operation) => db.transaction(operation),
          add: rag.add,
          configure: rag.configure,
          ingest: rag.ingest,
          query: rag.query,
        }),
      ),
    maxHits,
  );
}

export function projectFor(db: CodeIndexDB, input: string) {
  return projectsFor(db).register(input).project;
}
