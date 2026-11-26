import type { McpTool } from '../../../tool.js';
export const LIST_DIRECTORY_TOOL = {
  name: 'list_directory',
  description:
    'List files under a path prefix. Reads from the index when populated; falls back to a bounded disk scan when the index has nothing for the path (project not indexed, or directory created in this session).',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, path: { type: 'string' }, depth: { type: 'number' } },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;
