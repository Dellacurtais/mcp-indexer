import type {
  ExploreRunListRow,
  ExploreRunRow,
  ExploreTrailEntry,
  InsertExploreRunData,
  RawRow,
} from './interfaces/explore-runs.js';
import type { DB } from './types.js';

export function insert(db: DB, d: InsertExploreRunData): number {
  const r = db
    .prepare(
      `INSERT INTO explore_runs
         (project_id, task, model, status, stop_reason, duration_ms, tool_calls,
          input_tokens, output_tokens, cached_input_tokens, cost_usd, trail, report)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      d.projectId,
      d.task,
      d.model,
      d.status,
      d.stopReason,
      d.durationMs,
      d.toolCalls,
      d.inputTokens,
      d.outputTokens,
      d.cachedInputTokens,
      d.costUsd,
      JSON.stringify(d.trail ?? []),
      d.report,
    );
  return Number(r.lastInsertRowid);
}

function hydrate(row: RawRow): ExploreRunRow {
  let trail: ExploreTrailEntry[] = [];
  try {
    trail = JSON.parse(row.trail ?? '[]') as ExploreTrailEntry[];
  } catch {
    /* keep [] */
  }
  return { ...row, trail };
}

export function get(db: DB, id: number): ExploreRunRow | undefined {
  const row = db.prepare('SELECT * FROM explore_runs WHERE id = ?').get(id) as RawRow | undefined;
  return row ? hydrate(row) : undefined;
}

/** Newest-first list for a project (omits the heavy report + trail columns). */
export function listByProject(db: DB, projectId: number, limit = 50): ExploreRunListRow[] {
  return db
    .prepare(
      `SELECT id, project_id, task, model, status, stop_reason, duration_ms, tool_calls,
              input_tokens, output_tokens, cached_input_tokens, cost_usd, created_at
       FROM explore_runs WHERE project_id = ? ORDER BY id DESC LIMIT ?`,
    )
    .all(projectId, limit) as ExploreRunListRow[];
}
export type {
  ExploreRunListRow,
  ExploreRunRow,
  ExploreTrailEntry,
  InsertExploreRunData,
} from './interfaces/explore-runs.js';
