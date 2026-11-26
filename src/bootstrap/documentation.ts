import { basename } from 'node:path';
import type { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import { RagRuntime } from './rag.js';
import { openDb, resolveRoot } from './workspace.js';

export async function withRag<T>(operation: (app: RagRuntime, db: CodeIndexDB) => T | Promise<T>) {
  const { db } = openDb();
  try {
    return await operation(new RagRuntime(db), db);
  } finally {
    db.close();
  }
}
export function projectFor(db: CodeIndexDB, input: string) {
  const root = resolveRoot(input);
  return db.getProjectByPath(root) ?? db.createProject(basename(root), root);
}
