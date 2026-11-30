import type { McpTool } from '../../tool.js';
export const PACK_CONTEXT_TOOL = {
  name: 'pack_context',
  description:
    'One-shot dense context pack for a task. Returns ranked hybrid hits as `path:line — kind name — signature` plus a compact symbol skeleton of the top files. Prefer this as the FIRST retrieval call — one call replaces several search/skeleton/read round-trips. Accepts natural language or an identifier.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      sources: { type: 'array', items: { type: 'string', enum: ['code', 'docs'] } },
      query: { type: 'string', description: 'natural language or an identifier' },
      limit: { type: 'number', description: 'max ranked hits (default 12, max 30)' },
    },
    required: ['project_name', 'query'],
  },
} satisfies Omit<McpTool, 'handler'>;
