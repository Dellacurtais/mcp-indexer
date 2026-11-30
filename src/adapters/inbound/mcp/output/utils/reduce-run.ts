import type { ParsedRunCommand, ReducerInput, ReducerOutput } from '../interfaces/smart-reducers.js';
import {
  rebuildRunCommand,
  reduceGitPushPullBody,
  reduceGitStatusBody,
  reduceLogsDedupeBody,
  reduceNpmInstallBody,
  reduceTestRunnerBody,
} from './command-output.js';
import { parseRunCommand } from './grep.js';
import { elisionNotice } from './version-control.js';

/**
 * ls / find / dir — when output is many entries, keep the first 20 and
 * follow with an extension breakdown.
 */
export function reduceLsFindBody(stdout: string): string | null {
  const lines = stdout.split('\n').filter((l) => l.trim());
  if (lines.length < 30) return null;
  const byExt = new Map<string, number>();
  let noExt = 0;
  for (const line of lines) {
    const m = /\.([a-zA-Z0-9]+)\s*$/.exec(line);
    if (m) byExt.set(m[1], (byExt.get(m[1]) ?? 0) + 1);
    else noExt++;
  }
  const sorted = [...byExt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out: string[] = [];
  out.push(...lines.slice(0, 20));
  out.push('');
  out.push(`[smart-reducer: ${lines.length} total entries; top extensions:`);
  for (const [ext, count] of sorted.slice(0, 10)) out.push(`  .${ext}: ${count}`);
  if (noExt > 0) out.push(`  (no extension): ${noExt}`);
  out.push(']');
  return out.join('\n');
}

export function applyPerCommandReducer(parsed: ParsedRunCommand): string | null {
  const { head, sub } = parsed;

  if (head === 'git') {
    if (sub === 'status') {
      const newStdout = reduceGitStatusBody(parsed.stdout);
      if (newStdout === parsed.stdout) return null;
      return rebuildRunCommand(
        parsed,
        newStdout,
        parsed.stderr,
        `[smart-reducer: git_status — dropped help lines, capped files per section]`,
      );
    }
    if (sub === 'push' || sub === 'pull' || sub === 'fetch') {
      const r = reduceGitPushPullBody(parsed);
      if (!r) return null;
      return rebuildRunCommand(parsed, r.stdout, r.stderr, r.marker);
    }
  }

  if (
    (head === 'npm' || head === 'pnpm' || head === 'yarn') &&
    (sub === 'install' || sub === 'i' || sub === 'add' || sub === 'ci')
  ) {
    const r = reduceNpmInstallBody(parsed.stdout, parsed.stderr);
    if (!r) return null;
    return rebuildRunCommand(
      parsed,
      r.stdout,
      r.stderr,
      `[smart-reducer: ${head}_install — kept warnings/errors/summary; trimmed progress noise]`,
    );
  }

  if (head === 'pytest') {
    const r = reduceTestRunnerBody(parsed, 'pytest');
    if (!r) return null;
    return rebuildRunCommand(parsed, r.stdout, r.stderr, r.marker);
  }
  if (head === 'vitest' || /\bvitest\b/.test(parsed.command)) {
    const r = reduceTestRunnerBody(parsed, 'vitest');
    if (!r) return null;
    return rebuildRunCommand(parsed, r.stdout, r.stderr, r.marker);
  }
  if (head === 'jest' || /\bjest\b/.test(parsed.command)) {
    const r = reduceTestRunnerBody(parsed, 'jest');
    if (!r) return null;
    return rebuildRunCommand(parsed, r.stdout, r.stderr, r.marker);
  }

  if ((head === 'docker' && sub === 'logs') || (head === 'kubectl' && sub === 'logs')) {
    const newStdout = reduceLogsDedupeBody(parsed.stdout);
    if (newStdout === null) return null;
    return rebuildRunCommand(
      parsed,
      newStdout,
      parsed.stderr,
      `[smart-reducer: ${head}_logs — collapsed consecutive identical lines]`,
    );
  }

  if (head === 'ls' || head === 'find' || head === 'dir') {
    const newStdout = reduceLsFindBody(parsed.stdout);
    if (newStdout === null) return null;
    return rebuildRunCommand(
      parsed,
      newStdout,
      parsed.stderr,
      `[smart-reducer: ${head} — first 20 entries + extension breakdown]`,
    );
  }

  return null;
}

export function reduceRunCommandHeadTail({ content, cap }: ReducerInput): ReducerOutput {
  const headBudget = Math.floor(cap * 0.4);
  const tailBudget = Math.floor(cap * 0.5);
  const head = content.slice(0, headBudget);
  const tail = content.slice(content.length - tailBudget);
  const elided = content.length - headBudget - tailBudget;
  const reduced =
    head +
    `\n${elisionNotice('run_command head/tail', content.length, headBudget + tailBudget).trim()} — ${elided} chars elided from middle\n` +
    tail;
  return { content: reduced, applied: true };
}

export function reduceRunCommand({ content, cap }: ReducerInput): ReducerOutput {
  if (content.length <= cap) return { content, applied: false };

  const parsed = parseRunCommand(content);
  if (parsed) {
    const reduced = applyPerCommandReducer(parsed);
    if (reduced && reduced.length < content.length) {
      // Per-command shaping may still exceed cap (lots of warnings / huge
      // stack trace). Run head/tail as a final safety net in that case.
      if (reduced.length > cap) {
        return reduceRunCommandHeadTail({ content: reduced, cap });
      }
      return { content: reduced, applied: true };
    }
  }

  return reduceRunCommandHeadTail({ content, cap });
}
