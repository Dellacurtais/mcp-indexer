import type { CodeIndexDB } from '../../adapters/outbound/sqlite/db.js';
import { openDb } from '../workspace.js';

export function withIndexDatabase<T>(read: (database: CodeIndexDB) => T): T {
  const { db } = openDb();
  try {
    return read(db);
  } finally {
    db.close();
  }
}
