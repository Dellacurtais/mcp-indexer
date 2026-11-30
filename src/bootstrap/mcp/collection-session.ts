import type { DocumentSession } from '../../application/ports/interfaces/document-reader.js';
import { ProfileModelCache } from '../../adapters/outbound/models/profile-model-cache.js';
import { ProfileModels } from '../../adapters/outbound/models/profile-models.js';
import { openDb } from '../workspace.js';
import { RagRuntime } from '../rag.js';
export function openCollection(name: string): DocumentSession {
  const { db } = openDb();
  try {
    const cache = new ProfileModelCache(),
      models = new ProfileModels(cache),
      rag = new RagRuntime(db, models);
    rag.documents.require(name);
    let closing: Promise<void> | undefined;
    async function close() {
      try {
        await cache.dispose();
      } finally {
        db.close();
      }
    }
    return { query: rag.query, close: () => (closing ??= close()) };
  } catch (error) {
    db.close();
    throw error;
  }
}
