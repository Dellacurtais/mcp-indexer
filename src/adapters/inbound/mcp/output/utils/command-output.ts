import type { ParsedRunCommand } from '../interfaces/smart-reducers.js';

export function rebuildRunCommand(
  parsed: ParsedRunCommand,
  newStdout: string,
  newStderr: string,
  marker: string,
): string {
  const out: string[] = [`$ ${parsed.command}`];
  out.push(`exit code: ${parsed.exitCode ?? 'killed'}${parsed.timedOut ? ' (timed out)' : ''}`);
  if (newStdout.trim()) {
    out.push('--- stdout ---');
    out.push(newStdout);
  }
  if (newStderr.trim()) {
    out.push('--- stderr ---');
    out.push(newStderr);
  }
  if (marker) out.push(marker);
  return out.join('\n');
}

/**
 * git status: drop the `(use "git ...")` help lines and cap files per
 * section. Works for both long form (starts with "On branch") and
 * porcelain (`-s`/`--porcelain`).
 */
export function reduceGitStatusBody(stdout: string): string {
  const lines = stdout.split('\n');
  if (lines.length === 0) return stdout;
  const isLong = /^(On branch |HEAD detached )/.test(lines[0]);
  if (!isLong) {
    const groups = new Map<string, string[]>();
    for (const line of lines) {
      if (!line.trim()) continue;
      const prefix = line.slice(0, 2);
      const arr = groups.get(prefix) ?? [];
      arr.push(line);
      groups.set(prefix, arr);
    }
    const out: string[] = [];
    for (const [prefix, arr] of groups) {
      if (arr.length <= 5) out.push(...arr);
      else {
        out.push(...arr.slice(0, 5));
        out.push(`... ${arr.length - 5} more line(s) with prefix '${prefix}'`);
      }
    }
    return out.join('\n');
  }
  const out: string[] = [];
  let pending: string[] = [];
  const flush = (): void => {
    if (pending.length <= 5) out.push(...pending);
    else {
      out.push(...pending.slice(0, 5));
      // No leading tab on the summary line: that's deliberate so the
      // second pass of this reducer doesn't mistake the summary for a
      // file entry and re-process it (would otherwise stack markers).
      out.push(`... ${pending.length - 5} more file(s)`);
    }
    pending = [];
  };
  for (const line of lines) {
    if (/^\s+\(use /.test(line)) continue;
    if (line.startsWith('\t')) {
      pending.push(line);
    } else {
      flush();
      out.push(line);
    }
  }
  flush();
  return out.join('\n');
}

/**
 * git push / pull / fetch — success path distills to the ref-update lines
 * (To <url> + range  branch -> branch); failure path keeps everything so
 * the agent can read the real error.
 */
export function reduceGitPushPullBody(
  parsed: ParsedRunCommand,
): { stdout: string; stderr: string; marker: string } | null {
  if (parsed.exitCode !== 0) return null;
  // git push/pull/fetch write status to stderr by design.
  const scan = [parsed.stderr, parsed.stdout].join('\n').split('\n');
  const keep: string[] = [];
  for (const line of scan) {
    if (/^To /.test(line)) keep.push(line);
    else if (/^\s+[0-9a-f]+\.\.[0-9a-f]+\s+\S+\s+->\s+\S+/.test(line)) keep.push(line);
    else if (/^Already up to date\.?$/.test(line)) keep.push(line);
    else if (/^Updating [0-9a-f]+\.\.[0-9a-f]+/.test(line)) keep.push(line);
    else if (/^Fast-forward/.test(line)) keep.push(line);
    else if (/^\s+\d+ files? changed/.test(line)) keep.push(line);
  }
  const summary = keep.length > 0 ? keep.join('\n') : `${parsed.head} ${parsed.sub ?? ''}: ok`.trim();
  return {
    stdout: '',
    stderr: summary,
    marker: `[smart-reducer: ${parsed.head}_${parsed.sub} — success distilled to ref-update lines]`,
  };
}

/**
 * npm / pnpm / yarn install — keep warnings, errors, and the final
 * "added N packages" summary. Drop progress spinners / "Progress: resolved …".
 */
export function reduceNpmInstallBody(
  stdout: string,
  stderr: string,
): { stdout: string; stderr: string } | null {
  const keep = (src: string): string[] => {
    const out: string[] = [];
    for (const line of src.split('\n')) {
      if (!line.trim()) continue;
      // Braille progress spinners (used by pnpm/yarn) — start with U+2800 range
      if (/^[⠀-⣿]/.test(line)) continue;
      // "Progress: resolved 123, reused 45, downloaded 6, added 0" — noisy
      if (/^Progress: resolved\s/.test(line)) continue;
      // Generic percentage progress
      if (/^\s*\[[#=\-> ]+\]\s+\d+\/\d+/.test(line)) continue;
      // npm/pnpm/yarn warnings/errors
      if (/^(npm |yarn |pnpm )?(warn|err|error|notice|info)\b/i.test(line)) {
        out.push(line);
        continue;
      }
      // pnpm package totals: "Packages: +123 -45"
      if (/^Packages:\s+[+-]\d+/.test(line)) {
        out.push(line);
        continue;
      }
      // Final summary lines from any of the three
      if (/^(added|removed|changed|audited)\s+\d+\s+package/i.test(line)) {
        out.push(line);
        continue;
      }
      if (/^up to date(,|\.| in )/i.test(line)) {
        out.push(line);
        continue;
      }
      if (/^Done in /.test(line)) {
        out.push(line);
        continue;
      }
      if (/found \d+ vulnerabilit/i.test(line)) {
        out.push(line);
        continue;
      }
    }
    return out;
  };
  const newStdout = keep(stdout).join('\n');
  const newStderr = keep(stderr).join('\n');
  const newLen = newStdout.length + newStderr.length;
  const oldLen = stdout.length + stderr.length;
  if (newLen >= oldLen) return null;
  return { stdout: newStdout, stderr: newStderr };
}

/**
 * pytest / vitest / jest — failure mode keeps the FAILURES block to the
 * end; success mode keeps just the last few lines (summary).
 */
export function reduceTestRunnerBody(
  parsed: ParsedRunCommand,
  kind: 'pytest' | 'vitest' | 'jest',
): { stdout: string; stderr: string; marker: string } | null {
  const combined = [parsed.stdout, parsed.stderr].filter(Boolean).join('\n');
  const lines = combined.split('\n');
  if (lines.length < 20) return null;

  if (parsed.exitCode === 0) {
    const final = lines.slice(-10).join('\n');
    return {
      stdout: final,
      stderr: '',
      marker: `[smart-reducer: ${kind} success — kept final summary only]`,
    };
  }

  let anchorIdx = -1;
  if (kind === 'pytest') {
    anchorIdx = lines.findIndex((l) => /^=+\s*(FAILURES?|ERRORS?)\s*=+$/.test(l));
  } else {
    // vitest/jest: "FAIL " lines or "Failed Tests" separators
    anchorIdx = lines.findIndex((l) => /^(FAIL |⎯+\s*Failed Tests\s*\d+)/.test(l) || /^\s+FAIL\s/.test(l));
  }
  if (anchorIdx === -1) {
    return {
      stdout: lines.slice(-15).join('\n'),
      stderr: '',
      marker: `[smart-reducer: ${kind} failure — no FAILURES anchor; kept last 15 lines]`,
    };
  }
  return {
    stdout: lines.slice(anchorIdx).join('\n'),
    stderr: '',
    marker: `[smart-reducer: ${kind} failure — kept FAILURES section onward]`,
  };
}

/**
 * docker/kubectl logs — collapse runs of consecutive identical lines
 * (ignoring timestamp prefix) into `[same as previous × N times]`.
 */
export function reduceLogsDedupeBody(stdout: string): string | null {
  const lines = stdout.split('\n');
  if (lines.length < 20) return null;

  const normalize = (line: string): string =>
    line
      .replace(/^\S*\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?\s*/, '')
      .replace(/^\d{2}:\d{2}:\d{2}(\.\d+)?\s*/, '');

  const out: string[] = [];
  let lastNorm: string | null = null;
  let lastLine = '';
  let runCount = 0;

  const flushRun = (): void => {
    if (runCount > 1) out.push(`[same as previous × ${runCount - 1} more time(s), last: ${lastLine}]`);
  };

  for (const line of lines) {
    const n = normalize(line);
    if (n === lastNorm) {
      runCount++;
      lastLine = line;
    } else {
      flushRun();
      out.push(line);
      lastNorm = n;
      lastLine = line;
      runCount = 1;
    }
  }
  flushRun();

  if (out.length >= lines.length) return null;
  return out.join('\n');
}
