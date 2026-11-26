import type { LLMFileAnalysis } from '../../../../../domain/code/interfaces/index.js';

// ─── Types ───────────────────────────────────────────────────────

export interface TreeSitterResult {
  /** Structural analysis (symbols, refs, deps). No summary/concepts — those need LLM. */
  analysis: Partial<LLMFileAnalysis>;
  /** True if tree-sitter handled the language. False = fall back to LLM. */
  supported: boolean;
  /** Language detected from extension. */
  language: string;
}
