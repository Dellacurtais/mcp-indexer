/** Per-tool base byte budget (the `base` fed to capFor). Dense by default so
 *  Copilot gets compact output even when it omits an explicit limit. */
export const DEFAULT_BASE = 12_000;

export const TOOL_BASE: Record<string, number> = {
  get_project_pulse: 2_000,
  get_project_stats: 2_000,
  get_project_overview: 8_000,
  get_repo_map: 8_000,
  get_architecture: 8_000,
  search: 6_000,
  grep_code: 6_000,
  search_concepts: 6_000,
  search_by_kind: 4_000,
  semantic_neighbors: 4_000,
  get_file_skeleton: 6_000,
  get_file_structure: 4_000,
  read_file: 24_000,
  pack_context: 8_000,
  exec_command: 24_000,
};

export const CEILING = 1_000_000;

/** Read-only retrieval surface advertised to the client. */
export const DEFAULT_ALLOWLIST: readonly string[] = [
  'get_project_pulse',
  'get_project_overview',
  'get_project_stats',
  'get_repo_map',
  'get_architecture',
  'search',
  'grep_code',
  'search_by_kind',
  'search_concepts',
  'semantic_neighbors',
  'get_file_skeleton',
  'get_file_structure',
  'read_file',
  'find_references',
  'get_symbol_body',
  'get_class_members',
  'get_hierarchy',
  'find_implementations',
  'prepare_edit',
  'list_directory',
  'get_dependencies',
  'get_dependents',
  'pack_context',
  'rag_search_docs',
  'rag_read_doc',
  'rag_doc_outline',
  'agent_explore',
  'agent_explore_result',
  'reindex',
];

/**
 * Lean default surface — one high-value tool per stage of the orient→search→drill
 * →navigate→graph flow. Agents (Copilot especially) pick tools more accurately
 * from a small, well-named set; the full surface is opt-in via `MCP_TOOLS=full`.
 */
export const CORE_ALLOWLIST: readonly string[] = [
  'pack_context',
  'rag_search_docs',
  'rag_read_doc',
  'rag_doc_outline',
  'get_project_pulse',
  'get_architecture',
  'search',
  'grep_code',
  'get_file_skeleton',
  'read_file',
  'find_references',
  'get_symbol_body',
  'get_dependencies',
  'agent_explore',
  'agent_explore_result',
  'reindex',
];

/** The opt-in exec tools — NEVER part of the read-only set; only added on top. */
export const EXEC_ALLOWLIST: readonly string[] = ['exec_command', 'write_stdin', 'list_sessions'];
