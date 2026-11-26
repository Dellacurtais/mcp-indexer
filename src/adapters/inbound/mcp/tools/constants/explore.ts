export const JOB_TTL_MS = 15 * 60 * 1000;

export const MAX_JOBS = 30;

export const DESC =
  'Delegate a "find / understand / where" investigation to a CHEAP explorer SUB-AGENT (model set in ' +
  'the dashboard) that runs a read-only loop over THIS project and returns a FULL markdown report ' +
  '(summary, relevant files+lines, key symbols, code snippets, dependency edges, next actions). ' +
  'Output is uncapped — YOU spend no tokens exploring. It runs in the BACKGROUND: this call returns ' +
  'the report if it finishes quickly, otherwise a job id — then call agent_explore_result to get it. ' +
  'USE for "how does X work", "where is Y", "what calls Z", "map this feature"; NOT for a trivial ' +
  'single-symbol lookup (use search / get_symbol_body / pack_context).';
