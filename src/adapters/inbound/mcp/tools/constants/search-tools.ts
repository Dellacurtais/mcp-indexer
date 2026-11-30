import type { McpTool } from '../../tool.js';
export const SEARCH_TOOL = {
  name: 'search',
  description:
    'Search files and symbols (FTS + semantic). mode=auto routes identifier queries to FTS and natural language to hybrid. Refine to cut noise: set type="symbols" for code symbols, and languages=["typescript"] (or exclude_languages=["css","scss","html"]) to scope by language.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      query: { type: 'string' },
      mode: { type: 'string', enum: ['auto', 'fts', 'vector', 'hybrid'] },
      type: { type: 'string', enum: ['files', 'symbols', 'all'] },
      limit: { type: 'number' },
      languages: {
        type: 'array',
        items: { type: 'string' },
        description: 'keep only these languages, e.g. ["typescript"]',
      },
      exclude_languages: {
        type: 'array',
        items: { type: 'string' },
        description: 'drop these languages, e.g. ["css","scss","html"]',
      },
    },
    required: ['project_name', 'query'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const SEARCH_GLOBAL_TOOL = {
  name: 'search_global',
  description: 'Search across all projects',
  inputSchema: {
    type: 'object',
    properties: { query: { type: 'string' }, limit: { type: 'number' } },
    required: ['query'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const SEARCH_CONCEPTS_TOOL = {
  name: 'search_concepts',
  description: 'Find files by concept',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, concept: { type: 'string' } },
    required: ['project_name', 'concept'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const SEARCH_BY_KIND_TOOL = {
  name: 'search_by_kind',
  description:
    'Search symbols by kind. Common kinds: function, class, interface, type, enum, method, property, variable, constant.',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, kind: { type: 'string' }, limit: { type: 'number' } },
    required: ['project_name', 'kind'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const GREP_CODE_TOOL = {
  name: 'grep_code',
  description:
    'Textual search across project files with filters (language/layer/glob). Results capped at max_results (default 20). Use literal=true for exact string matching.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      pattern: { type: 'string' },
      literal: { type: 'boolean' },
      case_sensitive: { type: 'boolean' },
      language: { type: 'string' },
      layer: { type: 'string' },
      glob: { type: 'string' },
      max_results: { type: 'number' },
    },
    required: ['project_name', 'pattern'],
  },
} satisfies Omit<McpTool, 'handler'>;
