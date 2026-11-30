import type { ReducerInput, ReducerOutput } from '../interfaces/smart-reducers.js';

export const elisionNotice = (label: string, original: number, kept: number): string =>
  `\n[smart-reducer: ${label} — kept ${kept}/${original} chars]\n`;

/**
 * git_log reducer: keep the FIRST few commits (newest, since git log is
 * reverse-chronological) and the LAST few (oldest in the window) so the
 * agent sees both ends. Commits are split on the blank line between them.
 *
 * Heuristic budget: ~40% head, ~40% tail, ~20% safety margin. We never
 * grow content; if input <= cap we return as-is.
 */
export function reduceGitLog({ content, cap }: ReducerInput): ReducerOutput {
  if (content.length <= cap) return { content, applied: false };
  const commits = content.split(/\n(?=commit [0-9a-f]{7,40})/);
  if (commits.length <= 4) return { content, applied: false };

  const headBudget = Math.floor(cap * 0.4);
  const tailBudget = Math.floor(cap * 0.4);

  const head: string[] = [];
  let used = 0;
  for (const c of commits) {
    if (used + c.length + 1 > headBudget) break;
    head.push(c);
    used += c.length + 1;
  }
  const remaining = commits.slice(head.length);
  const tail: string[] = [];
  let usedTail = 0;
  for (let i = remaining.length - 1; i >= 0; i--) {
    const c = remaining[i];
    if (usedTail + c.length + 1 > tailBudget) break;
    tail.unshift(c);
    usedTail += c.length + 1;
  }
  if (head.length + tail.length >= commits.length) {
    return { content, applied: false };
  }
  const elidedCount = commits.length - head.length - tail.length;
  const reduced =
    head.join('\n') +
    `\n\n[smart-reducer: git_log — elided ${elidedCount} middle commit(s) of ${commits.length} total]\n\n` +
    tail.join('\n');
  return { content: reduced, applied: true };
}

/**
 * git_diff reducer: keep the FILE HEADERS for every changed file and the
 * first few hunks of each. This preserves the answer to "what files were
 * touched and what kind of change in each" even when the full diff is
 * massive. Within each file we keep the headers + the first 2 hunks.
 */
export function reduceGitDiff({ content, cap }: ReducerInput): ReducerOutput {
  if (content.length <= cap) return { content, applied: false };
  // Split per-file ("diff --git" markers).
  const files = content.split(/\n(?=diff --git )/);
  if (files.length === 0) return { content, applied: false };

  const reducedFiles: string[] = [];
  let total = 0;
  let elidedFiles = 0;
  let elidedHunks = 0;
  for (const f of files) {
    if (total > cap * 0.85) {
      elidedFiles++;
      continue;
    }
    // Per-file: keep headers + first 2 hunks.
    const hunks = f.split(/\n(?=@@ )/);
    if (hunks.length <= 3) {
      reducedFiles.push(f);
      total += f.length + 1;
      continue;
    }
    const kept = [hunks[0], ...hunks.slice(1, 3)].join('\n');
    const elided = hunks.length - 3;
    elidedHunks += elided;
    const piece = kept + `\n[smart-reducer: git_diff — ${elided} hunk(s) elided in this file]\n`;
    reducedFiles.push(piece);
    total += piece.length + 1;
  }
  if (elidedFiles === 0 && elidedHunks === 0) {
    // Reducer found nothing to elide (every file already small).
    return { content, applied: false };
  }
  let out = reducedFiles.join('\n');
  if (elidedFiles > 0) {
    out += `\n\n[smart-reducer: git_diff — ${elidedFiles} file(s) entirely elided due to budget]\n`;
  }
  return { content: out, applied: true };
}
