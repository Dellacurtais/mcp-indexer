import type {
  ExportFormat,
  ExportSection,
  RunStatus,
  SnapshotCategory,
  SnapshotScope,
  SymbolKind,
  WebhookEvent,
} from './project.js';

// ─── Index Run ────────────────────────────────────────────────────

/** 'structural' = tree-sitter + FTS only (no LLM/embeddings). Migration 139. */
export type RunKind = 'full' | 'structural';

export interface IndexRun {
  id: number;
  project_id: number;
  started_at: string;
  finished_at: string | null;
  status: RunStatus;
  total_files: number;
  indexed_files: number;
  skipped_files: number;
  error_count: number;
  provider: string | null;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  embedding_tokens: number;
  estimated_cost_usd: number;
  /** JSON `{scan_ms, analyze_ms, embed_ms, sweep_ms}` (migration 138). */
  phase_timings_json: string | null;
  peak_rss_mb: number | null;
  kind: RunKind;
}

// ─── Cost Tracking ────────────────────────────────────────────────

export interface CostRecord {
  id: number;
  project_id: number;
  run_id: number | null;
  provider: string;
  model: string;
  operation: 'analysis' | 'embedding';
  file_path: string | null;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  created_at: string;
}

export interface CostSummary {
  total_cost_usd: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_embedding_tokens: number;
  /** Cost attributed to LLM analysis operations (summaries, symbol extraction). */
  llm_analysis_cost_usd: number;
  /** Cost attributed to embedding operations (vector store). */
  embedding_cost_usd: number;
  by_provider: Record<string, { cost_usd: number; input_tokens: number; output_tokens: number }>;
  by_project: Record<string, { cost_usd: number; runs: number }>;
  runs: number;
}

// ─── Context Snapshots ────────────────────────────────────────────

export interface ContextSnapshot {
  id: number;
  project_id: number;
  title: string;
  category: SnapshotCategory;
  content: string;
  tags: string; // JSON array
  created_at: string;
  updated_at: string;
  created_by: string;
  /** MD5 of the text fed to the embedding service. NULL = needs embedding. */
  embedding_hash: string | null;
  /** Memory provenance (migration 114): manual | agent | session | compaction | index. */
  source: string;
  /** 0..1 salience used to rank retrieval and survive consolidation (migration 114). */
  importance: number;
  /** Usage signal for retrieval ranking / decay (migration 114). */
  last_accessed_at: string | null;
  access_count: number;
  /** Soft-delete timestamp (migration 146). NULL = live; non-null = archived
   *  by the consolidator and excluded from every agent-facing read path. */
  archived_at?: string | null;
  /** Why the row was archived: "merged:<winnerId>" | "stale+cold+low-importance". */
  archived_reason?: string | null;
  /** Memory scope (migration 145). 'project' (default) or 'user' (global, on
   *  the reserved project 0). */
  scope?: SnapshotScope;
}

// ─── Webhooks ─────────────────────────────────────────────────────

export interface Webhook {
  id: number;
  project_id: number | null;
  url: string;
  events: string; // JSON array
  secret: string | null;
  active: boolean;
  last_triggered: string | null;
  last_status: number | null;
  created_at: string;
}

export interface WebhookPayload {
  event: WebhookEvent;
  timestamp: string;
  project: {
    id: number;
    name: string;
    root_path: string;
  };
  data: Record<string, unknown>;
}

// ─── Diff ─────────────────────────────────────────────────────────

export interface DiffSymbolEntry {
  name: string;
  kind: SymbolKind;
  signature: string;
}

export interface DiffFileModified {
  path: string;
  language: string;
  summary_before: string;
  summary_after: string;
  symbols_added: DiffSymbolEntry[];
  symbols_removed: DiffSymbolEntry[];
  concepts_added: string[];
  concepts_removed: string[];
}

export interface DiffFileEntry {
  path: string;
  language: string;
  summary: string;
}

export interface RunDiff {
  project_id: number;
  run_before: number;
  run_after: number;
  files_added: DiffFileEntry[];
  files_removed: DiffFileEntry[];
  files_modified: DiffFileModified[];
  total_symbols_added: number;
  total_symbols_removed: number;
  concepts_added: string[];
  concepts_removed: string[];
}

// ─── Export ───────────────────────────────────────────────────────

export interface ExportOptions {
  projectId: number;
  projectName: string;
  format: ExportFormat;
  sections: ExportSection[];
  outputPath?: string;
  includeSnapshots: boolean;
  includeCosts: boolean;
}
