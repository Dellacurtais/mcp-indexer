import type { McpTool } from '../../../tool.js';
export const GET_FILE_STRUCTURE_TOOL = {
  name: 'get_file_structure',
  description:
    'Get file details and symbols. Hard-capped to max_symbols (default 50) to protect context limits. Use get_file_skeleton if you just need a broad outline.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      max_symbols: { type: 'number', description: 'Max symbols to list. Default 50.' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result marker. Set true if you believe the file changed since a previous call. Default false.',
      },
    },
    required: ['project_name', 'file_path'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_FILE_SKELETON_TOOL = {
  name: 'get_file_skeleton',
  description:
    'Markdown digest of a file: header + role + imports + exports + a nested symbol outline. Token-cheap; prefer this over reading whole files. Capped by max_symbols (default 100).',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      kind: { type: 'string', description: 'Filter by symbol kind' },
      filter: { type: 'string', description: 'Regex on symbol name' },
      max_symbols: { type: 'number', description: 'Max symbols listed (default 100)' },
    },
    required: ['project_name', 'file_path'],
  },
} satisfies Omit<McpTool, 'handler'>;
