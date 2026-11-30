export interface ReducerInput {
  content: string;
  cap: number;
}

export interface ReducerOutput {
  /** Reduced content. Caller still applies the generic cap as a fail-safe. */
  content: string;
  /** True when the reducer actually shrank the content. */
  applied: boolean;
}

/**
 * run_command reducer: parse the envelope emitted by tools/shell.ts
 * (`$ <command>` + `exit code: N` + optional `--- stdout ---` /
 * `--- stderr ---` blocks) and dispatch to a per-command sub-reducer when
 * we recognize the head (git status, npm install, pytest, docker logs, …).
 *
 * Sub-reducers are deterministic and idempotent, like the generic ones.
 * If parsing fails or no sub-reducer applies, we fall through to the
 * head/tail elision below — that path stays bit-stable with the v1
 * behavior so prefix caches remain hot for unrecognized commands.
 */

export interface ParsedRunCommand {
  command: string;
  head: string;
  sub: string | null;
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
}
