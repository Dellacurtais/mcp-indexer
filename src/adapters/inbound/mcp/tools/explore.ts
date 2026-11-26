import { defineTool, type McpTool } from '../tool.js';
import { AGENT_EXPLORE_TOOL, AGENT_EXPLORE_RESULT_TOOL } from './constants/explore-tools.js';
import { withProject } from './utils/project-tool.js';
import { renderExploration } from './utils/explore-output.js';

const agentExplore = defineTool({
  ...AGENT_EXPLORE_TOOL,
  handler: withProject(async (args, { exploration }, project) => {
    const task = String(args.task ?? '').trim();
    if (!task) return 'agent_explore: `task` is required — describe what to investigate.';
    return renderExploration(
      await exploration.start(project.id, project.name, task, args.scope as string),
      '',
    );
  }),
});

const agentExploreResult = defineTool({
  ...AGENT_EXPLORE_RESULT_TOOL,
  handler: async (args, { exploration }) => {
    const id = String(args.job_id ?? '').trim();
    if (!id) return 'agent_explore_result: `job_id` is required (returned by a prior `agent_explore` call).';
    return renderExploration(await exploration.poll(id), id);
  },
});
export const exploreTools: McpTool[] = [agentExplore, agentExploreResult];
