import type { ConsolidationCandidate } from './interfaces/memory-consolidation.js';
import type { DB } from './types.js';

export function listConsolidationCandidates(
  db: DB,
  idleSeconds: number,
  limit: number,
): ConsolidationCandidate[] {
  return db
    .prepare(
      `
    SELECT p.id AS project_id, p.name AS project_name
    FROM projects p
    WHERE EXISTS (
      SELECT 1 FROM snapshots s WHERE s.project_id = p.id AND s.archived_at IS NULL
    )
    AND NOT EXISTS (
      SELECT 1 FROM coder_sessions cs
      WHERE cs.project_id = p.id
        AND (cs.status = 'running'
             OR cs.updated_at >= datetime('now', '-' || CAST(? AS INTEGER) || ' seconds'))
    )
    AND (
      SELECT MAX(s.updated_at) FROM snapshots s
      WHERE s.project_id = p.id AND s.archived_at IS NULL
    ) > COALESCE((
      SELECT MAX(l.created_at) FROM memory_distill_log l
      WHERE l.project_id = p.id AND l.trigger = 'consolidation'
    ), '0000-00-00')
    LIMIT ?
  `,
    )
    .all(idleSeconds, Math.max(1, limit)) as ConsolidationCandidate[];
}
export type { ConsolidationCandidate } from './interfaces/memory-consolidation.js';
