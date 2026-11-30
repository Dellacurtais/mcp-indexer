import type { McpTool } from '../../tool.js';
import { EXEC_DESC } from './exec.js';
import {
  DEFAULT_EXEC_YIELD_MS,
  DEFAULT_WRITE_YIELD_MS,
  MAX_YIELD_MS,
  DEFAULT_MAX_OUTPUT_CHARS,
  HARD_MAX_OUTPUT_CHARS,
} from '../../../../../domain/terminal/constants/sessions.js';
export const EXEC_COMMAND_TOOL = {
  name: 'exec_command',
  description: EXEC_DESC,
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      cmd: { type: 'string', description: 'Shell command line (/bin/sh -c, or cmd.exe /c on Windows).' },
      workdir: {
        type: 'string',
        description: 'Working dir; relative resolves against the project root. Default: project root.',
      },
      tty: {
        type: 'boolean',
        description: 'Force a real pty (node-pty). Only when the command gates on isatty(). Default false.',
      },
      yield_time_ms: {
        type: 'number',
        description: `Wait for output before returning. Default ${DEFAULT_EXEC_YIELD_MS}, max ${MAX_YIELD_MS}.`,
      },
      max_output_tokens: {
        type: 'number',
        description: `Cap on accumulated output chars. Default ${DEFAULT_MAX_OUTPUT_CHARS}.`,
      },
      cols: { type: 'number', description: 'TTY columns (pty mode). Default 120.' },
      rows: { type: 'number', description: 'TTY rows (pty mode). Default 30.' },
    },
    required: ['cmd'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const WRITE_STDIN_TOOL = {
  name: 'write_stdin',
  description:
    'Send bytes to an exec_command session\'s stdin, then yield briefly for new output. Use chars="" ' +
    'to poll a live session. No newline is auto-appended — include \\n for line-buffered REPLs. A session ' +
    'that exited cannot be reopened.',
  inputSchema: {
    type: 'object',
    properties: {
      session_id: { type: 'string', description: 'Session id from a prior exec_command.' },
      chars: { type: 'string', description: 'Bytes to write (no auto newline). Empty = poll.' },
      yield_time_ms: {
        type: 'number',
        description: `Wait after writing. Default ${DEFAULT_WRITE_YIELD_MS}, max ${MAX_YIELD_MS}.`,
      },
    },
    required: ['session_id'],
  },
} satisfies Omit<McpTool, 'handler'>;

export const LIST_SESSIONS_TOOL = {
  name: 'list_sessions',
  description:
    'List active exec_command sessions (id, status, age, idle). Use BEFORE write_stdin to confirm a ' +
    'session still exists. Returns "(no active sessions)" when empty.',
  inputSchema: { type: 'object', properties: {} },
} satisfies Omit<McpTool, 'handler'>;
