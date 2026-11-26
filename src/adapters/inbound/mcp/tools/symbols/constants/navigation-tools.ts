import type { McpTool } from '../../../tool.js';
export const GET_SYMBOL_DETAILS_TOOL = {
  name: 'get_symbol_details',
  description: 'Get symbol details by ID',
  inputSchema: {
    type: 'object',
    properties: {
      symbol_id: { type: 'number' },
      project_name: {
        type: 'string',
        description:
          'Project that owns the symbol — needed to resolve the id when per-project DBs are split.',
      },
    },
    required: ['symbol_id'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_CLASS_MEMBERS_TOOL = {
  name: 'get_class_members',
  description: 'Get members of a class',
  inputSchema: {
    type: 'object',
    properties: { class_name: { type: 'string' }, project_name: { type: 'string' } },
    required: ['class_name', 'project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_HIERARCHY_TOOL = {
  name: 'get_hierarchy',
  description: 'Get class/interface hierarchy (extends, implements, subclasses)',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      symbol_name: { type: 'string' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'symbol_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const FIND_IMPLEMENTATIONS_TOOL = {
  name: 'find_implementations',
  description: 'Find implementations of an interface',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      interface_name: { type: 'string' },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result check. Use ONLY when you legitimately believe the underlying data changed since a previous fetch (file edited, index re-built). Default false.',
      },
    },
    required: ['project_name', 'interface_name'],
  },
} satisfies Omit<McpTool, 'handler'>;
