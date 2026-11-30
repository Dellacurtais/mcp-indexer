import { defineTool, type McpTool } from '../tool.js';
import {
  LIST_PROJECTS_TOOL,
  GET_PROJECT_STATS_TOOL,
  GET_PROJECT_OVERVIEW_TOOL,
  GET_PROJECT_PULSE_TOOL,
  GET_ARCHITECTURE_TOOL,
  GET_REPO_MAP_TOOL,
} from './constants/projects-tools.js';
import { withProject } from './utils/project-tool.js';

const list_projects = defineTool({
  ...LIST_PROJECTS_TOOL,
  handler: (args, { projects }) => projects.list(),
});

const get_project_stats = defineTool({
  ...GET_PROJECT_STATS_TOOL,
  handler: withProject((args, { projects }, project) => projects.stats(project)),
});

const get_project_overview = defineTool({
  ...GET_PROJECT_OVERVIEW_TOOL,
  handler: withProject((args, { projects }, project) =>
    projects.overview(project, {
      compact: args.compact as boolean | undefined,
      maxFiles: args.max_files as number | undefined,
      maxTokens: args.max_tokens as number | undefined,
    }),
  ),
});

const get_project_pulse = defineTool({
  ...GET_PROJECT_PULSE_TOOL,
  handler: withProject((args, { projects }, project) => projects.pulse(project)),
});

const get_architecture = defineTool({
  ...GET_ARCHITECTURE_TOOL,
  handler: withProject((args, { projects }, project) => projects.architecture(project)),
});

const get_repo_map = defineTool({
  ...GET_REPO_MAP_TOOL,
  handler: withProject((args, { projects }, project) =>
    projects.map(project, { maxTokens: args.max_tokens as number | undefined }),
  ),
});
export const projectTools: McpTool[] = [
  list_projects,
  get_project_stats,
  get_project_overview,
  get_project_pulse,
  get_repo_map,
  get_architecture,
];
