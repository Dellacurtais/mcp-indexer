import type { McpTool } from '../../tool.js';
export const REINDEX_TOOL = {
  name: 'reindex',
  description:
    "Build or refresh a project's code index (structural symbols + FTS + local embeddings). Runs in the background and returns immediately — call get_project_pulse to watch coverage. Indexes the CURRENT project by default; pass `path` (an absolute folder) to index a specific one. Use it when the index is empty or stale.",
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'optional absolute folder to index; defaults to the current project',
      },
      project_name: { type: 'string' },
    },
  },
} satisfies Omit<McpTool, 'handler'>;
