export interface ProjectHygieneRow {
  id: number;
  name: string;
  root_path: string;
  pending_vector_gc: number;
  file_count: number;
  vector_count: number;
  orphan_vector_ids: number;
  stale_runs: number;
  duplicate_vector_ids: number;
  mixed_case_languages: number;
}
