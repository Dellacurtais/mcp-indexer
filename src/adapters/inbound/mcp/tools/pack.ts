import { defineTool, type McpTool } from '../tool.js';
import { PACK_CONTEXT_TOOL } from './constants/pack-tools.js';
import { withProject } from './utils/project-tool.js';
import { renderContext } from './utils/context-output.js';

const pack_context = defineTool({
  ...PACK_CONTEXT_TOOL,
  handler: withProject(async (args, { context }, project) => {
    const query = String(args.query ?? args.task ?? '').trim();
    if (!query)
      return 'pack_context needs a non-empty "query" — the task in plain language (e.g. "how does the reranker work") or a symbol name.';
    return renderContext(query, await context.collect(project, query, args.sources, args.limit as number));
  }),
});
export const packTools: McpTool[] = [pack_context];
