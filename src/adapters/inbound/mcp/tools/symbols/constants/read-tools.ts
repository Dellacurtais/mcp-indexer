import type { McpTool } from '../../../tool.js';
export const GET_SYMBOL_BODY_TOOL = {
  name: 'get_symbol_body',
  description:
    'Extract just the body (line range) of a symbol — token-cheap alternative to reading the whole file.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: { type: 'string', description: 'Optional, for disambiguation' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const SEMANTIC_NEIGHBORS_TOOL = {
  name: 'semantic_neighbors',
  description:
    'Find top-K symbols semantically similar to a given symbol using vector search. Useful for discovering related implementations, helpers, or wrappers — complements grep_code when names differ but behavior is similar. Requires vector coverage (see get_project_pulse).',
  inputSchema: {
    type: 'object',
    properties: {
      symbol_id: {
        type: 'number',
        description: 'Seed symbol id. Use search_by_kind or get_file_skeleton to discover ids.',
      },
      project_name: {
        type: 'string',
        description:
          'Project that owns the symbol — needed to resolve the id when per-project DBs are split.',
      },
      limit: { type: 'number', description: 'Max neighbors to return (default 10)' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the vector index changed since a previous fetch. Default false.',
      },
    },
    required: ['symbol_id'],
  },
} satisfies Omit<McpTool, 'handler'>;
