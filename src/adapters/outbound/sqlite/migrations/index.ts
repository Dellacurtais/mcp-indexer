import type { DB } from './interfaces/index.js';

/** Highest version represented by the baseline schema. */
export function getSchemaVersion(db: DB): number {
  try {
    const row = db.prepare('SELECT MAX(version) AS v FROM schema_version').get() as
      | { v: number | null }
      | undefined;
    return row?.v ?? 0;
  } catch {
    return 0;
  }
}

/**
 * No-op: the full schema is created by `initSchema()` from the generated
 * baseline. Kept for call-site compatibility with `CodeIndexDB`.
 */
export function runMigrations(_db: DB): void {
  /* baseline schema is applied in initSchema(); nothing to migrate */
}
export type { Migration } from './interfaces/index.js';
