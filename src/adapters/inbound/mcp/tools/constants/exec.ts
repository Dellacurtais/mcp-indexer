import {
  DEFAULT_EXEC_YIELD_MS,
  DEFAULT_MAX_OUTPUT_CHARS,
} from '../../../../../domain/terminal/constants/sessions.js';
export const EXEC_DESC =
  'Run a shell command in the project root as a PERSISTENT session and return what it emits within ' +
  '`yield_time_ms`. If still running, you get a `session_id` to drive with `write_stdin` (REPLs, ' +
  'scaffolders, interactive CLIs). For a one-shot command just read the output and let it exit.\n' +
  'NOTE: this tool executes real system commands (opt-in, MCP_EXEC=1); it runs alongside the ' +
  'read-only retrieval tools. Use only in trusted projects.\n' +
  `Defaults: yield_time_ms=${DEFAULT_EXEC_YIELD_MS}, max_output_tokens=${DEFAULT_MAX_OUTPUT_CHARS}, tty=false.`;
