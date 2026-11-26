/**
 * Index format on stderr (see cli/commands/index-cmd.ts:24 and :43):
 *   "  <phase> <current>/<total>            \r"   (carriage-return progress)
 *   "indexed N/M files (...)"               (final line, \n)
 *   "embedded N/M candidates (...)"         (final line, \n)
 * The regex below matches both the live counter and the final summary.
 */
export const PROGRESS_RE =
  /\b(?<phase>indexed|embedding|embedded|indexing)\b\s*(?<cur>\d+)?\s*(?:\/\s*(?<total>\d+))?/i;
