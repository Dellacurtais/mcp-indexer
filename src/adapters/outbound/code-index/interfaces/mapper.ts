/**
 * Path-based file classifier. Decides whether a scanned file is worth
 * paying full LLM + embedding cost for, or can be downgraded / skipped
 * entirely.
 *
 * Today only the `excluded` branch is wired into the scanner — files
 * that cleanly fail the path/size heuristics never reach Tree-sitter or
 * the LLM. The other tiers are returned for future use (cost dashboards,
 * tier-aware embedding) but do not yet alter pipeline behavior. Keeping
 * the function pure makes it easy to test and to extend with content
 * heuristics or graph signals later without changing the scanner.
 *
 * Heuristics intentionally err on the side of *keeping* a file when
 * uncertain — false negatives cost a few extra tokens, false positives
 * silently drop code from the index.
 */

export type FileIndexTier = 'core' | 'support' | 'on_demand' | 'excluded';

export interface ClassificationResult {
  tier: FileIndexTier;
  reason: string;
}
