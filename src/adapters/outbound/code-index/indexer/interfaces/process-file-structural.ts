export interface ProcessFileStructuralResult {
  fileId: number;
  /** Tree-sitter handled the language (symbols/refs/deps are fresh). */
  supported: boolean;
  symbolCount: number;
}
