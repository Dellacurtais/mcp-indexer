import type { McpTool } from '../../../tool.js';
export const PREPARE_EDIT_TOOL = {
  name: 'prepare_edit',
  description:
    'One-shot context bundle for editing a symbol: body + callers + neighbors + imports + tests. Replaces 5+ separate calls. Callers are capped by max_callers (default 10) and sorted by proximity (same file > same dir > rest). If the symbol name is ambiguous, returns candidate list — pass file_path to disambiguate.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      file_path: {
        type: 'string',
        description: 'Optional, for disambiguation when symbol_name is not unique',
      },
      max_callers: { type: 'number', description: 'Max callers listed (default 10)' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
} satisfies Omit<McpTool, 'handler'>;
