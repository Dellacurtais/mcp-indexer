import type { McpTool } from '../../../tool.js';
export const GET_RECENTLY_MODIFIED_FILES_TOOL = {
  name: 'get_recently_modified_files',
  description: 'List recently indexed/modified files.',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, limit: { type: 'number' } },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_DEPENDENCIES_TOOL = {
  name: 'get_dependencies',
  description: 'Get file dependencies (imports)',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, file_path: { type: 'string' } },
    required: ['project_name', 'file_path'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_DEPENDENTS_TOOL = {
  name: 'get_dependents',
  description: 'Get files that depend on a given file',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, file_path: { type: 'string' } },
    required: ['project_name', 'file_path'],
  },
} satisfies Omit<McpTool, 'handler'>;
