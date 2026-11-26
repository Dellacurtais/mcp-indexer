import type { Database } from 'better-sqlite3';
import type { EmbeddingCoverage } from '../db/interfaces/embeddings.js';
export function publishedCoverage(db: Database, id: number, legacy: EmbeddingCoverage): EmbeddingCoverage {
  const row = db.prepare('SELECT active FROM rag_scopes WHERE scope=?').get('code:' + id) as
    | { active: number | null }
    | undefined;
  if (!row?.active) return legacy;
  const used = db
    .prepare('SELECT kind,COUNT(DISTINCT entity) AS n FROM rag_items WHERE gen=? GROUP BY kind')
    .all(row.active) as { kind: string; n: number }[];
  const count = (name: string) => used.find((r) => r.kind === name)?.n ?? 0;
  return {
    ...legacy,
    files_embedded: count('file'),
    symbols_embedded: count('symbol'),
    symbol_bodies_embedded: count('symbol_body'),
  };
}
