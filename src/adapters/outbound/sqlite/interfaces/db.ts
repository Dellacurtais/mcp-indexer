/**
 * Real constituent of a SYNTHETIC union project (global session). Lightweight
 * mirror of code-agent's `LinkedProject` (kept local because @ctx/store must
 * not depend on @ctx/code-agent).
 */
export interface UnionProjectLink {
  project_id: number;
  name: string;
  root_path: string;
  is_primary: boolean;
}
