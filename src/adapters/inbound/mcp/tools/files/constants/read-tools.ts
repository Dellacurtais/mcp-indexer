import type { McpTool } from '../../../tool.js';
export const READ_FILE_TOOL = {
  name: 'read_file',
  description:
    'Read a file slice with smart defaults. Auto-returns the whole file when it has ≤800 lines (no pagination needed for most source files).\n' +
    '\n' +
    'Decision tree (follow this BEFORE calling read_file):\n' +
    "1. Don't know total_lines? → call get_file_skeleton FIRST. It returns file size + outline in <100 tokens.\n" +
    '2. File ≤800 lines → read_file returns the whole file in one call (auto-full).\n' +
    '3. File >800 + you know the symbol name → pass `symbol: "<name>"` (or call get_symbol_body).\n' +
    '4. File >800 + you have a stack frame / grep hit → pass `around_line: <n>` to get the enclosing function.\n' +
    '5. File >800 + you know a string → pass `search_term:` to center the window on the first match.\n' +
    '6. File >800 + you need everything → pass `force: true` (returns the full file in one call).\n' +
    '\n' +
    'NEVER: paginate more than twice on the same file. After 2 calls without finding what you need, switch tactics (skeleton, symbol, grep, force). The doom-loop guard aborts repetitive turns.',
  inputSchema: {
    type: 'object',
    properties: {
      project_name: { type: 'string' },
      file_path: { type: 'string' },
      symbol: {
        type: 'string',
        description:
          'Return only the body of this symbol (function/class/etc.). Wins over start_line/end_line/search_term when set.',
      },
      around_line: {
        type: 'number',
        description:
          'Return the symbol body that contains this 1-indexed line. Useful when you have a stack frame or grep hit.',
      },
      search_term: {
        type: 'string',
        description: 'Center the read window around the first match of this regex (case-insensitive).',
      },
      start_line: { type: 'number' },
      end_line: { type: 'number' },
      max_lines: { type: 'number', description: 'Default 400.' },
      force: {
        type: 'boolean',
        description: 'Return the full file in one call. Use for files >800 lines when you need everything.',
      },
      force_reread: {
        type: 'boolean',
        description:
          'Bypass the duplicate-result marker. Set true ONLY when you believe the file changed since a previous read. Orthogonal to `force` — `force` controls truncation (size), `force_reread` controls cache (skip the dup-content marker). Default false.',
      },
    },
    required: ['project_name', 'file_path'],
  },
} satisfies Omit<McpTool, 'handler'>;
