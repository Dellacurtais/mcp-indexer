import type { McpTool } from '../../tool.js';
import { DESC } from './explore.js';
export const AGENT_EXPLORE_TOOL = {
  name: 'agent_explore',
  uncapped: true,
  description: DESC,
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      task: { type: 'string', description: 'What to investigate, in plain language.' },
      scope: { type: 'string', description: 'Optional path/dir/glob/module hints to focus the search.' },
    },
    required: ['task'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const AGENT_EXPLORE_RESULT_TOOL = {
  name: 'agent_explore_result',
  uncapped: true,
  description:
    'Fetch the result of a running `agent_explore` job by its job_id. Long-polls and returns the ' +
    'full markdown report when ready, or a progress snapshot to call again. Use this after ' +
    '`agent_explore` returned a job id instead of the report.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      job_id: { type: 'string', description: 'The job id returned by a prior `agent_explore` call.' },
    },
    required: ['job_id'],
  },
} satisfies Omit<McpTool, 'handler'>;
