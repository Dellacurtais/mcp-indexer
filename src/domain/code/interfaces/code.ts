import type { SymbolKind } from './project.js';

// ─── LLM Analysis ────────────────────────────────────────────────

export interface LLMReference {
  symbol_name: string;
  kind: SymbolKind;
  line?: number;
  /** Start column of the reference (1-based). Tree-sitter only; migration 141. */
  col?: number;
  snippet?: string;
}

export interface LLMSymbol {
  name: string;
  kind: SymbolKind;
  signature: string;
  parent: string | null;
  extends_from?: string;
  implements_list?: string[];
  modifiers: string[];
  return_type: string | null;
  parameters: string | null;
  line: number | null;
  /** End line of the symbol (1-indexed). Provided by tree-sitter; may be absent for LLM-extracted symbols. */
  end_line?: number;
  /** Start column (1-based, UTF-16 units — Monaco-compatible). Tree-sitter only; migration 141. */
  col?: number;
  /**
   * Per-language visibility (migration 141): TS export/default, Rust pub,
   * Go uppercase, PHP non-private member, Python non-underscore top-level;
   * fallback = top-level. Drives project-wide prefix completion.
   */
  exported?: boolean;
  comment: string | null;
  tags: string[];
}

export interface LLMFileAnalysis {
  language: string;
  summary: string;
  concepts: string[];
  dependencies: string[];
  internal_deps: string[];
  external_deps: string[];
  notes: string[];
  complexity: string;
  layer?: string;
  is_entry_point?: boolean;
  is_test?: boolean;
  is_generated?: boolean;
  symbols: LLMSymbol[];
  references?: LLMReference[];
}

export interface AnalysisResult {
  analysis: LLMFileAnalysis;
  inputTokens: number;
  outputTokens: number;
}

// ─── Database Records ─────────────────────────────────────────────

export interface DBFile {
  id: number;
  project_id: number;
  path: string;
  language: string;
  size: number;
  line_count: number;
  content_hash: string;
  summary: string;
  concepts: string; // JSON array
  dependencies: string; // JSON array
  internal_deps: string; // JSON array
  external_deps: string; // JSON array
  notes: string; // JSON array
  complexity: string;
  layer: string;
  is_entry_point: number; // SQLite boolean
  is_test: number;
  is_generated: number;
  /**
   * Content hash at the last SEMANTIC (LLM) pass — migration 139. Diverging
   * from `content_hash` marks the file's summary/concepts as stale; NULL on
   * structurally-indexed files that never saw the LLM.
   */
  semantic_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface DBSymbol {
  id: number;
  project_id: number;
  file_id: number;
  file_path: string;
  name: string;
  kind: SymbolKind;
  signature: string;
  parent: string | null;
  modifiers: string; // JSON array
  return_type: string | null;
  parameters: string | null;
  line: number | null;
  /** Start column (1-based) — migration 141; NULL on pre-141 rows until re-extract. */
  col: number | null;
  /** End line (1-based) — migration 141. */
  end_line: number | null;
  /** Visibility flag (migration 141) — see LLMSymbol.exported. */
  exported: number;
  comment: string | null;
  tags: string; // JSON array
  created_at: string;
  /**
   * Deterministic symbol identity. Derived from
   * `kind + name + parent + signature` (not `line`, which changes on
   * every edit), prefixed by project id and file path. Populated by
   * migration 002 for legacy rows and at upsert time for new ones.
   */
  stable_id: string | null;
}
