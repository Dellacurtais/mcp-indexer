import type { ProviderName } from './project.js';

// ─── Model Discovery ─────────────────────────────────────────────

export interface DiscoveredModel {
  id: string;
  provider: ProviderName;
  name: string;
  capabilities: string[];
  cached_at: string;
}

// ─── File Snapshot (for diff) ─────────────────────────────────────

export interface FileSnapshot {
  id: number;
  run_id: number;
  project_id: number;
  file_path: string;
  content_hash: string;
  summary: string;
  concepts: string; // JSON array
  symbols: string; // JSON array
}

// ─── Vector ID Tracking ───────────────────────────────────────────

export interface VectorIdRecord {
  id: number;
  project_id: number;
  vector_id: string;
  file_path: string | null;
  type: 'file' | 'symbol' | 'symbol_body' | 'snapshot';
  created_at: string;
}

// ─── Stats ────────────────────────────────────────────────────────

export interface ProjectStats {
  file_count: number;
  symbol_count: number;
  languages: Record<string, number>;
  total_lines: number;
  total_size: number;
  last_indexed: string | null;
  /** Last structural (tree-sitter only) pass; see Project.structural_indexed_at. */
  structural_indexed_at: string | null;
  /** Files whose semantic layer (LLM summary/embeddings) lags current content. */
  semantic_stale_count: number;
  run_count: number;
}

// ─── Progress Callback ───────────────────────────────────────────

export interface IndexProgress {
  current: number;
  total: number;
  currentFile: string;
  elapsedMs: number;
  costUsd: number;
}

export type ProgressCallback = (progress: IndexProgress) => void;

// ─── Dependency Graph ────────────────────────────────────────────

export interface DBFileDependency {
  id: number;
  import_path: string;
  dep_type: string;
  target_file_path: string | null;
}

export interface DBFileDependent {
  id: number;
  import_path: string;
  source_file_path: string;
}

// ─── Symbol References (Call Graph) ──────────────────────────────

export interface DBSymbolReference {
  id: number;
  project_id: number;
  symbol_id: number | null;
  symbol_name: string;
  referencing_file_id: number;
  referencing_file_path: string;
  line: number | null;
  /** Start column (1-based) — migration 141; NULL on pre-141 rows. */
  col: number | null;
  context: string | null;
}

// ─── Symbol Relations (Hierarchy) ────────────────────────────────

export interface DBSymbolRelation {
  id: number;
  project_id: number;
  symbol_id: number;
  related_symbol_name: string;
  relation_type: 'extends' | 'implements' | 'mixes' | 'overrides';
}

// ─── Snapshot Version ────────────────────────────────────────────

export interface SnapshotVersion {
  id: number;
  snapshot_id: number;
  version: number;
  title: string;
  category: string;
  content: string;
  tags: string;
  updated_at: string;
  updated_by: string;
}
