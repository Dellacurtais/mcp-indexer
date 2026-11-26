/**
 * Top-level project-scoped tables. Deleting these clears ALL of a project's
 * data because `ON DELETE CASCADE` + the FTS AFTER-DELETE triggers fan out to
 * the children (files → symbols/file_snapshots/file_concepts/file_dependencies/
 * symbol_references/symbol_relations/*_fts; runs → costs; snapshots →
 * snapshot_versions/*_fts; coder_sessions → coder_messages → coder_tool_calls;
 * pipelines → pipeline_executions). Listing only the parents keeps this from
 * silently going stale when a new child table is added.
 */
export const PROJECT_SCOPED_TABLES = [
  'files',
  'runs',
  'snapshots',
  'webhooks',
  'vector_ids',
  'coder_session_groups',
  'coder_sessions',
  'pipelines',
  'pipeline_executions',
] as const;
