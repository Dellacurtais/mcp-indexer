import { defineTool } from '../../tool.js';
import { FIND_REFERENCES_TOOL, TRACE_USAGE_TOOL } from './constants/references-tools.js';
import { withProject } from '../utils/project-tool.js';

export const find_references = defineTool({
  ...FIND_REFERENCES_TOOL,
  handler: withProject((args, { references }, project) =>
    references.find(project, {
      symbolName: args.symbol_name as string,
      filePath: args.file_path as string | undefined,
      format: args.format as string | undefined,
    }),
  ),
});

export const trace_usage = defineTool({
  ...TRACE_USAGE_TOOL,
  handler: withProject((args, { references }, project) =>
    references.trace(project, {
      depth: args.depth as number | undefined,
      symbolName: args.symbol_name as string,
    }),
  ),
});
