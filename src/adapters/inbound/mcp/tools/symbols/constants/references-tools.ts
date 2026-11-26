import type { McpTool } from '../../../tool.js';
export const FIND_REFERENCES_TOOL = {
  name: 'find_references',
  description:
    'Find all files that reference a symbol. When the symbol name is ambiguous, the response includes a list of candidate definitions; pass file_path to scope references to a specific definition.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: {
        type: 'string',
        description: 'Optional, for disambiguation when symbol_name is defined in multiple files',
      },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const TRACE_USAGE_TOOL = {
  name: 'trace_usage',
  description: 'Trace the full usage tree of a symbol (who calls it, and who calls those callers)',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      depth: { type: 'number', description: 'Max depth (default 3)' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
} satisfies Omit<McpTool, 'handler'>;
