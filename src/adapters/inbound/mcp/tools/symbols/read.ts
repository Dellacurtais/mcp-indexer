import { defineTool } from '../../tool.js';
import { GET_SYMBOL_BODY_TOOL, SEMANTIC_NEIGHBORS_TOOL } from './constants/read-tools.js';
import { withProject } from '../utils/project-tool.js';

export const get_symbol_body = defineTool({
  ...GET_SYMBOL_BODY_TOOL,
  handler: withProject((args, { symbolContent }, project) =>
    symbolContent.body(project, {
      symbolName: args.symbol_name as string,
      filePath: args.file_path as string | undefined,
      format: args.format as string | undefined,
    }),
  ),
});

export const semantic_neighbors = defineTool({
  ...SEMANTIC_NEIGHBORS_TOOL,
  handler: (args, { symbolContent }) =>
    symbolContent.neighbors({
      projectName: args.project_name as string | undefined,
      symbolId: args.symbol_id as number,
      limit: args.limit as number | undefined,
    }),
});
