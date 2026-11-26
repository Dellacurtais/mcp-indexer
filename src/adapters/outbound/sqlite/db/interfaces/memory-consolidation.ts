/**
 * Project selection for the periodic memory consolidator (Workstream B).
 *
 * A project is a candidate when:
 *   - it has live snapshots to consolidate;
 *   - it is IDLE — no running session, and no session touched within the idle
 *     window (so we never merge rows a live run is actively writing);
 *   - it CHANGED since the last consolidation — its newest live snapshot is
 *     more recent than the last `consolidation` log row (skip-if-unchanged, so
 *     re-runs over a settled project are no-ops at the scheduler level).
 *
 * The hidden user-memory project (id 0) has no sessions, so it passes the idle
 * gate naturally and gets its near-duplicate preferences merged too.
 */
export interface ConsolidationCandidate {
  project_id: number;
  project_name: string;
}
