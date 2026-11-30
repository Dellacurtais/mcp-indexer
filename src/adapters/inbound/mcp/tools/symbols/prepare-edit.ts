import { defineTool } from '../../tool.js';
import { PREPARE_EDIT_TOOL } from './constants/prepare-edit-tools.js';
import { withProject } from '../utils/project-tool.js';

export const prepare_edit = defineTool({
  ...PREPARE_EDIT_TOOL,
  handler: withProject((args, { edits }, project) =>
    edits.prepare(project, {
      symbolName: args.symbol_name as string,
      filePath: args.file_path as string | undefined,
      maxCallers: args.max_callers as number | undefined,
      format: args.format as string | undefined,
    }),
  ),
});
