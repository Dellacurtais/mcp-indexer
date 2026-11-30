import {
  CORE_HINTS,
  CORE_PROMOTION_INDEGREE,
  HARD_EXCLUDE_BASENAMES,
  HARD_EXCLUDE_DIRS,
  HARD_EXCLUDE_SUFFIXES,
  ON_DEMAND_PATTERNS,
} from './constants/mapper.js';
import type { ClassificationResult, FileIndexTier } from './interfaces/mapper.js';

/**
 * Classify a file path. The caller has already applied gitignore /
 * .mcpindexignore — this function adds the heuristics that those
 * configs typically don't cover (build outputs, vendored bundles,
 * generated files inferred from path).
 *
 * `sizeBytes` lets us drop pathological cases (>1 MB single file, no
 * symbols expected) before paying for tree-sitter. The default budget
 * elsewhere is 200 KB; oversized files are excluded outright here.
 */
export function classifyPath(relativePath: string, sizeBytes: number): ClassificationResult {
  const path = relativePath.replace(/\\/g, '/');
  const lower = path.toLowerCase();
  const basename = lower.split('/').pop() ?? lower;

  // 1. Hard excludes — directories that scanner-level ignores tend to miss
  // when the user's gitignore is permissive (e.g. monorepos with vendored
  // sub-packages that ship `dist/` checked in).
  for (const dir of HARD_EXCLUDE_DIRS) {
    if (lower.includes(`/${dir}`) || lower.startsWith(dir)) {
      return { tier: 'excluded', reason: `inside ${dir}` };
    }
  }

  if (HARD_EXCLUDE_BASENAMES.has(basename)) {
    return { tier: 'excluded', reason: `lockfile (${basename})` };
  }

  for (const suffix of HARD_EXCLUDE_SUFFIXES) {
    if (lower.endsWith(suffix)) {
      return { tier: 'excluded', reason: `extension ${suffix}` };
    }
  }

  // 2. Size guard — pathologically large source files almost always come
  // from generators or accidental commits of compiled output.
  if (sizeBytes > 1_000_000) {
    return { tier: 'excluded', reason: `oversized (${(sizeBytes / 1024).toFixed(0)} KB)` };
  }

  // 3. Vendor / generated heuristics inferred from path tokens.
  if (/\/(vendor|third[-_]party|generated|gen|__generated__)\//.test(lower)) {
    return { tier: 'excluded', reason: 'vendor/generated path' };
  }

  // 4. On-demand: tests, fixtures, docs — kept in FTS but not load-bearing
  // for typical "how does X work" questions.
  for (const pat of ON_DEMAND_PATTERNS) {
    if (pat.test(lower)) {
      return { tier: 'on_demand', reason: 'tests/docs/migrations' };
    }
  }

  // 5. Core: matches a known important location.
  for (const pat of CORE_HINTS) {
    if (pat.test(lower)) {
      return { tier: 'core', reason: 'matches entrypoint pattern' };
    }
  }

  // 6. Everything else is `support` — indexed normally but not promoted.
  return { tier: 'support', reason: 'default' };
}

/**
 * Adjust a tier using an external graph signal (in-degree from
 * `file_dependencies`). Only promotes — never demotes — so tests and
 * docs stay `on_demand` even when widely imported.
 */
export function applyGraphPromotion(tier: FileIndexTier, indegree: number | undefined): FileIndexTier {
  if (!indegree || indegree < CORE_PROMOTION_INDEGREE) return tier;
  if (tier === 'support') return 'core';
  return tier;
}

/**
 * Quick check used by the scanner to drop files before reading content.
 * Equivalent to `classifyPath(...).tier === 'excluded'` but skips the
 * full classification when only the boolean answer is needed.
 */
export function isHardExcluded(relativePath: string): boolean {
  const lower = relativePath.replace(/\\/g, '/').toLowerCase();
  const basename = lower.split('/').pop() ?? lower;

  if (HARD_EXCLUDE_BASENAMES.has(basename)) return true;
  for (const suffix of HARD_EXCLUDE_SUFFIXES) if (lower.endsWith(suffix)) return true;
  for (const dir of HARD_EXCLUDE_DIRS) {
    if (lower.includes(`/${dir}`) || lower.startsWith(dir)) return true;
  }
  if (/\/(vendor|third[-_]party|generated|gen|__generated__)\//.test(lower)) return true;
  return false;
}
export type { ClassificationResult, FileIndexTier } from './interfaces/mapper.js';
