/** Grammar info for a supported language. */
export interface GrammarInfo {
  /** WASM filename inside tree-sitter-wasms/out/ */
  wasmFile: string;
  /** Canonical language name (matches LLMFileAnalysis.language) */
  language: string;
}
