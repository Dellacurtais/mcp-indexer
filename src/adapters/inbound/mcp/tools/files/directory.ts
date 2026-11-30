import { defineTool } from '../../tool.js';
import { LIST_DIRECTORY_TOOL } from './constants/directory-tools.js';
import { withProject } from '../utils/project-tool.js';

export const list_directory = defineTool({
  ...LIST_DIRECTORY_TOOL,
  handler: withProject((args, { directory }, project) =>
    directory.list(project, {
      path: args.path as string | undefined,
      depth: args.depth as number | undefined,
    }),
  ),
});
