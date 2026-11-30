import { defineTool } from '../../tool.js';
import {
  GET_SYMBOL_DETAILS_TOOL,
  GET_CLASS_MEMBERS_TOOL,
  GET_HIERARCHY_TOOL,
  FIND_IMPLEMENTATIONS_TOOL,
} from './constants/navigation-tools.js';
import { withProject } from '../utils/project-tool.js';

export const get_symbol_details = defineTool({
  ...GET_SYMBOL_DETAILS_TOOL,
  handler: (args, { symbols }) =>
    symbols.details({
      projectName: args.project_name as string | undefined,
      symbolId: args.symbol_id as number,
    }),
});

export const get_class_members = defineTool({
  ...GET_CLASS_MEMBERS_TOOL,
  handler: withProject((args, { symbols }, project) =>
    symbols.members(project, { className: args.class_name as string }),
  ),
});

export const get_hierarchy = defineTool({
  ...GET_HIERARCHY_TOOL,
  handler: withProject((args, { symbols }, project) =>
    symbols.hierarchy(project, { symbolName: args.symbol_name as string }),
  ),
});

export const find_implementations = defineTool({
  ...FIND_IMPLEMENTATIONS_TOOL,
  handler: withProject((args, { symbols }, project) =>
    symbols.implementations(project, { interfaceName: args.interface_name as string }),
  ),
});
