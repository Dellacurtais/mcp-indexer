import { defineTool, type McpTool } from '../tool.js';
import { REINDEX_TOOL } from './constants/reindex-tools.js';

const reindex = defineTool({
  ...REINDEX_TOOL,
  handler: (args, ctx) => {
    const { project, status, files } = ctx.reindex.start(
      typeof args.path === 'string' ? args.path : undefined,
      typeof args.project_name === 'string' ? args.project_name : undefined,
    );
    if (status === 'busy')
      return `Already indexing ${project.name} — ${files} files so far. Watch get_project_pulse for coverage.`;
    return `Indexing started for ${project.name} (${project.root_path}) in the background — call get_project_pulse to watch vector coverage. Currently ${files} files indexed.`;
  },
});
export const maintenanceTools: McpTool[] = [reindex];
