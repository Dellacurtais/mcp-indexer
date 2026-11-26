/**
 * grep_code reducer: cap matches per FILE so a single long file doesn't
 * crowd out matches in other files. Lines without a path prefix
 * (e.g. plain ripgrep output without --no-heading) pass through.
 *
 * We expect lines shaped like `path/to/file.ts:42: matched line`.
 */
export const GREP_PATH_RE = /^([^\s:]+(?:\.[a-zA-Z0-9]+)?):(\d+):/;

export const PER_FILE_CAP = Number(process.env.CODER_GREP_PER_FILE_CAP ?? 8);

export const RUN_COMMAND_SUB_HEADS = new Set([
  'git',
  'docker',
  'kubectl',
  'npm',
  'pnpm',
  'yarn',
  'cargo',
  'pip',
  'aws',
  'gh',
  'go',
]);
