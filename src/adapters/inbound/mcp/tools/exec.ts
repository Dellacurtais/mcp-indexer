import { defineTool, type McpTool } from '../tool.js';
import { EXEC_COMMAND_TOOL, WRITE_STDIN_TOOL, LIST_SESSIONS_TOOL } from './constants/exec-tools.js';

const execCommand = defineTool({
  ...EXEC_COMMAND_TOOL,
  handler: (args, ctx) => {
    try {
      return ctx.terminal.start(ctx.project(args.project_name as string).root_path, args);
    } catch (e) {
      return 'exec_command: ' + (e instanceof Error ? e.message : String(e));
    }
  },
});

const writeStdin = defineTool({
  ...WRITE_STDIN_TOOL,
  handler: (args, ctx) => ctx.terminal.write(args),
});

const listSessions = defineTool({
  ...LIST_SESSIONS_TOOL,
  handler: (_args, ctx) => ctx.terminal.list(),
});
export const execTools: McpTool[] = [execCommand, writeStdin, listSessions];
