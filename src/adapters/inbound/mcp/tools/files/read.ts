import { defineTool } from '../../tool.js';
import { READ_FILE_TOOL } from './constants/read-tools.js';
import { withProject } from '../utils/project-tool.js';

export const read_file = defineTool({
  ...READ_FILE_TOOL,
  handler: withProject((args, { files }, project) =>
    files.read(project, {
      filePath: args.file_path as string,
      symbol: args.symbol as string | undefined,
      aroundLine: args.around_line as number | undefined,
      startLine: args.start_line as number | undefined,
      endLine: args.end_line as number | undefined,
      maxLines: args.max_lines as number | undefined,
      force: args.force as boolean | undefined,
      searchTerm: args.search_term as string | undefined,
    }),
  ),
});
