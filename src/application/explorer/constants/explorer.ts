/** Read-only tools the explorer may call. exec/edit tools are never included. */
export const EXPLORER_TOOLSET: readonly string[] = [
  'pack_context',
  'search',
  'grep_code',
  'get_file_skeleton',
  'get_file_structure',
  'read_file',
  'find_references',
  'get_symbol_body',
  'get_dependencies',
  'get_dependents',
  'get_architecture',
  'list_directory',
  'semantic_neighbors',
];

export const TRAIL_SNIPPET = 3_000;
