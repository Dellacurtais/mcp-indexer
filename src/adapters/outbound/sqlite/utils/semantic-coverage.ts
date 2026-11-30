import type { Database } from 'better-sqlite3';
import type { EmbeddingCoverage } from '../db/interfaces/embeddings.js';
import { COVERAGE_COUNTS, COVERAGE_VECTORS } from '../constants/semantic-coverage.js';
import type { CoverageCount, CoverageVector } from '../interfaces/coverage-rows.js';

export function publishedCoverage(
  central: Database,
  catalog: Database,
  project: number,
  legacy: EmbeddingCoverage,
): EmbeddingCoverage {
  const generation = central
    .prepare('SELECT active FROM rag_scopes WHERE scope=?')
    .pluck()
    .get('code:' + project) as number | undefined;
  if (!generation) return legacy;
  let counts: CoverageCount[];
  if (central === catalog) {
    counts = central
      .prepare('WITH vectors AS (' + COVERAGE_VECTORS + ') ' + COVERAGE_COUNTS)
      .all({ project, generation }) as CoverageCount[];
  } else {
    // Split projects keep the structural tables on their own read connection.
    const vectors = central.prepare(COVERAGE_VECTORS).all({ generation }) as CoverageVector[];
    counts = catalog
      .prepare(
        "WITH vectors AS (SELECT json_extract(value,'$.kind') AS kind,json_extract(value,'$.entity') AS entity FROM json_each(@vectors)) " +
          COVERAGE_COUNTS,
      )
      .all({ project, vectors: JSON.stringify(vectors) }) as CoverageCount[];
  }
  const count = (kind: string) => counts.find((row) => row.kind === kind)?.n ?? 0;
  return {
    ...legacy,
    files_embedded: count('file'),
    symbols_embedded: count('symbol'),
    symbol_bodies_total: legacy.symbols_total,
    symbol_bodies_embedded: count('symbol_body'),
  };
}
