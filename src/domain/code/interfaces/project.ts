import type { SearchMode } from './retrieval.js';

// ─── Provider Types ───────────────────────────────────────────────

export type ProviderName =
  | 'anthropic'
  | 'openai'
  | 'openrouter'
  | 'deepseek'
  | 'gemini'
  | 'zai'
  | 'kimi-code';

export type SnapshotCategory =
  | 'architecture'
  | 'decision'
  | 'pattern'
  | 'convention'
  | 'todo'
  | 'note'
  | 'gotcha'
  | 'procedure'
  | 'user'
  | 'feedback';

/** Memory scope: project-bound facts vs. global facts about the user (migration 145). */
export type SnapshotScope = 'project' | 'user';

export type ExportFormat = 'markdown' | 'json';

export type ExportSection =
  | 'overview'
  | 'architecture'
  | 'files'
  | 'symbols'
  | 'concepts'
  | 'api'
  | 'snapshots'
  | 'changelog';

export type SymbolKind =
  | 'function'
  | 'class'
  | 'interface'
  | 'enum'
  | 'constant'
  | 'type'
  | 'method'
  | 'property'
  | 'variable'
  | 'module'
  | 'namespace'
  | 'other';

// 'completed_with_errors': run finished but some files or the embedding
// pipeline failed — the index is usable yet incomplete (error_count > 0).
// 'abandoned': stamped by markStaleRuns on runs orphaned by a crash.
export type RunStatus = 'running' | 'completed' | 'completed_with_errors' | 'failed' | 'abandoned';

export type WebhookEvent =
  | 'index.start'
  | 'index.done'
  | 'index.failed'
  | 'watch.changed'
  | 'snapshot.created';

export type FileLayer =
  | 'presentation'
  | 'business'
  | 'data'
  | 'infrastructure'
  | 'config'
  | 'test'
  | 'unknown';

// ─── Project ──────────────────────────────────────────────────────

export interface Project {
  id: number;
  name: string;
  root_path: string;
  description: string | null;
  group_name: string | null;
  provider: string | null;
  model: string | null;
  embeddings_enabled: number;
  search_mode: SearchMode;
  /** Per-project agent-memory toggle (migration 115; default 1 = on). */
  memory_enabled: number;
  /** Chosen Node runtime id (e.g. 'managed:20.11.0'); null = system default. */
  node_version: string | null;
  /** Shell id the runner launches commands with (e.g. 'git-bash'); null = system default. */
  runner_shell: string | null;
  /**
   * Builder-project config — JSON `{"stack":"react-ts","port":5180}`. When
   * set, this project was scaffolded as a V0-style builder (instrumented for
   * element selection); the project view shows the live-preview pane and
   * defaults the chat agent to `builder`. Null for ordinary projects.
   */
  builder_json: string | null;
  /**
   * Versão da linguagem por projeto (migration 157) — JSON
   * `{"php":"8.2","python":"3.11"}`. Entregue ao servidor LSP (Intelephense/Pyright)
   * para que completion/hover de símbolos nativos respeitem a versão. Null/ausente =
   * usar o default do servidor. Ver `@ctx/shared/utils/language-levels`.
   */
  language_levels: string | null;
  /**
   * Versão de RUNTIME (interpretador) por projeto para PHP/Python (migration 167)
   * — JSON `{"php":"managed:8.3.7","python":"managed:3.12.3"}`. É o interpretador
   * que o terminal/runner colocam no PATH (ver `runtime-resolve.ts`), distinto de
   * `language_levels` (alvo de análise do LSP). Node fica em `node_version`.
   * Null/ausente = default do sistema. Ver `@ctx/shared/utils/runtime-versions`.
   */
  runtime_versions: string | null;
  /**
   * Per-project package-manager preference (migration 169) — JSON
   * `{"node":"pnpm","python":"poetry"}`. Overrides the runner's lockfile
   * auto-detect and drives the dependency assistant (install/update). PHP is
   * fixed (composer), so no key. Missing/NULL = auto. Lives in the routed
   * `project_runtime_config` table; populated by the getProject overlay only.
   * See `@ctx/shared/utils/package-managers`.
   */
  package_managers: string | null;
  /**
   * Git remote URL + default branch (migration 170). Powers the cloud project
   * library: a synced project pointer carries `git_remote`, and "Import from
   * cloud" clones it. Auto-detected on open/scaffold; null when not a git repo.
   * Optional (like `framework`) so existing Project literals/mocks don't break.
   */
  git_remote?: string | null;
  default_branch?: string | null;
  /**
   * Project-level architecture summary written by `code-context enrich
   * --synthesize` (an LLM paragraph synthesized from the per-file summaries).
   * Null until enriched; surfaced at the top of `get_architecture`.
   */
  summary?: string | null;
  /**
   * Frontend framework inferred from package.json at READ time (not persisted;
   * set by the `get` handler). Drives the preview element-selector mode
   * ("react" native detection vs the generic "universal" picker). Undefined on
   * rows not fetched through `get` (e.g. `listProjects`).
   */
  framework?: 'next' | 'react' | 'vue' | 'angular' | null;
  created_at: string;
  updated_at: string;
  last_indexed: string | null;
  /**
   * Last STRUCTURAL pass (tree-sitter symbols + FTS, no LLM/embeddings) —
   * migration 139. `last_indexed` keeps meaning "semantic index". A project
   * is tool-usable (symbols/grep/skeleton) when EITHER is set.
   */
  structural_indexed_at: string | null;
  file_count: number;
  symbol_count: number;
  /**
   * 1 when this is a synthetic global-session union project (migration 155) —
   * its `root_path` is a directory of junctions/symlinks to real projects.
   * Hidden from `listProjects`. Undefined/0 for normal projects.
   */
  is_synthetic?: number;
}
