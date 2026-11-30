import type { McpTool } from '../../tool.js';
export const LIST_PROJECTS_TOOL = {
  name: 'list_projects',
  description: 'List all indexed projects',
  inputSchema: { type: 'object', properties: {} },
} satisfies Omit<McpTool, 'handler'>;

export const GET_PROJECT_STATS_TOOL = {
  name: 'get_project_stats',
  description: 'Get project statistics',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' } },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_PROJECT_OVERVIEW_TOOL = {
  name: 'get_project_overview',
  description:
    'Get project overview with file list and concepts. Use compact=true for dense output. In compact mode, file list is capped by max_files (default 50).',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      compact: { type: 'boolean' },
      max_tokens: { type: 'number' },
      max_files: { type: 'number', description: 'Max files listed in compact mode (default 50)' },
    },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_PROJECT_PULSE_TOOL = {
  name: 'get_project_pulse',
  description:
    'Ultra-compact Markdown project overview (~250 tokens). Use this as the FIRST contextualization tool.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
    },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_ARCHITECTURE_TOOL = {
  name: 'get_architecture',
  description:
    'Markdown architecture map: files grouped by layer + entry points + dependency hubs (most depended-on) + circular dependencies. Use after get_project_pulse to orient in an unfamiliar codebase.',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' } },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GET_REPO_MAP_TOOL = {
  name: 'get_repo_map',
  description:
    'Structural map of the repository (~2000 tokens). Shows key files weighted by importance (entry points, hubs, high-complexity) with their top symbols. Use after get_project_pulse for a mental model of the codebase architecture. Based on dependency graph analysis (PageRank-style scoring).',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      max_tokens: { type: 'number', description: 'Token budget (default 2000)' },
    },
    required: ['project_name'],
  },
} satisfies Omit<McpTool, 'handler'>;
