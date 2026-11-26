import type { DBFileDependency, DBFileDependent } from '../../../../domain/code/interfaces/index.js';
import { resolveDepToFile } from './path-resolver.js';
import type { DB, PathAlias } from './types.js';

export function upsert(
  db: DB,
  projectId: number,
  sourceFileId: number,
  sourceFilePath: string,
  internalDeps: string[],
  externalDeps: string[],
  aliases: PathAlias[],
): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM file_dependencies WHERE source_file_id = ?').run(sourceFileId);

    const insert = db.prepare(`
      INSERT INTO file_dependencies (project_id, source_file_id, target_file_id, import_path, dep_type)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const dep of internalDeps) {
      const target = resolveDepToFile(db, projectId, dep, sourceFilePath, aliases);
      insert.run(projectId, sourceFileId, target?.id ?? null, dep, 'internal');
    }

    for (const dep of externalDeps) {
      // A non-relative import can still be PROJECT-INTERNAL via a tsconfig path
      // alias (e.g. `@ctx/indexer/...` → `src/indexer/...`). Try to resolve it;
      // only genuinely external packages (no alias match) stay unresolved. This
      // is what made get_dependents/get_file_structure miss ~73% of edges.
      const target = resolveDepToFile(db, projectId, dep, sourceFilePath, aliases);
      insert.run(projectId, sourceFileId, target?.id ?? null, dep, target ? 'internal' : 'external');
    }
  });

  tx();
}

/**
 * Re-resolve dependency edges left unresolved (target_file_id NULL) at insert
 * time because the imported file hadn't been indexed yet (forward references).
 * Run once after the full structural pass, when every file row exists. Genuine
 * external packages (no alias/relative match) stay NULL. Returns rows fixed.
 */
export function resolveUnresolved(db: DB, projectId: number, aliases: PathAlias[]): number {
  const rows = db
    .prepare(
      `
    SELECT fd.id AS id, fd.import_path AS import_path, sf.path AS source_path
    FROM file_dependencies fd
    JOIN files sf ON sf.id = fd.source_file_id
    WHERE fd.project_id = ? AND fd.target_file_id IS NULL
  `,
    )
    .all(projectId) as Array<{ id: number; import_path: string; source_path: string }>;
  const upd = db.prepare(
    "UPDATE file_dependencies SET target_file_id = ?, dep_type = 'internal' WHERE id = ?",
  );
  let resolved = 0;
  const tx = db.transaction(() => {
    for (const r of rows) {
      const target = resolveDepToFile(db, projectId, r.import_path, r.source_path, aliases);
      if (target) {
        upd.run(target.id, r.id);
        resolved++;
      }
    }
  });
  tx();
  return resolved;
}

export function getDependencies(db: DB, fileId: number): DBFileDependency[] {
  return db
    .prepare(
      `
    SELECT fd.id, fd.import_path, fd.dep_type, f.path as target_file_path
    FROM file_dependencies fd
    LEFT JOIN files f ON f.id = fd.target_file_id
    WHERE fd.source_file_id = ?
    ORDER BY fd.dep_type, fd.import_path
  `,
    )
    .all(fileId) as DBFileDependency[];
}

export function getDependents(db: DB, projectId: number, fileId: number): DBFileDependent[] {
  return db
    .prepare(
      `
    SELECT fd.id, fd.import_path, sf.path as source_file_path
    FROM file_dependencies fd
    JOIN files sf ON sf.id = fd.source_file_id
    WHERE fd.target_file_id = ? AND fd.project_id = ?
    ORDER BY sf.path
  `,
    )
    .all(fileId, projectId) as DBFileDependent[];
}

/** Most depended-on files (in-degree) — single GROUP BY over the dep graph. */
export function getTopHubs(
  db: DB,
  projectId: number,
  limit: number,
): Array<{ path: string; dependents: number }> {
  return db
    .prepare(
      `
    SELECT f.path as path, COUNT(*) as dependents
    FROM file_dependencies fd
    JOIN files f ON f.id = fd.target_file_id
    WHERE fd.project_id = ? AND fd.target_file_id IS NOT NULL
    GROUP BY fd.target_file_id
    ORDER BY dependents DESC, f.path ASC
    LIMIT ?
  `,
    )
    .all(projectId, limit) as Array<{ path: string; dependents: number }>;
}

export function getCircular(db: DB, projectId: number): Array<{ path_a: string; path_b: string }> {
  return db
    .prepare(
      `
    SELECT DISTINCT f1.path as path_a, f2.path as path_b
    FROM file_dependencies d1
    JOIN file_dependencies d2 ON d1.target_file_id = d2.source_file_id
      AND d2.target_file_id = d1.source_file_id
    JOIN files f1 ON f1.id = d1.source_file_id
    JOIN files f2 ON f2.id = d1.target_file_id
    WHERE d1.project_id = ? AND f1.path < f2.path
  `,
    )
    .all(projectId) as Array<{ path_a: string; path_b: string }>;
}
