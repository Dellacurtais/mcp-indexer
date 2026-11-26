import { defineTool } from '../../tool.js';
import { GET_FILE_STRUCTURE_TOOL, GET_FILE_SKELETON_TOOL } from './constants/structure-tools.js';
import { withProject } from '../utils/project-tool.js';

export const get_file_structure = defineTool({
  ...GET_FILE_STRUCTURE_TOOL,
  handler: withProject((args, { structure }, project) =>
    structure.describe(project, {
      filePath: args.file_path as string,
      maxSymbols: args.max_symbols as number | undefined,
    }),
  ),
});

export const get_file_skeleton = defineTool({
  ...GET_FILE_SKELETON_TOOL,
  handler: withProject((args, { structure }, project) =>
    structure.skeleton(project, {
      filePath: args.file_path as string,
      kind: args.kind as string | undefined,
      filter: args.filter as string | undefined,
      maxSymbols: args.max_symbols as number | undefined,
    }),
  ),
});
