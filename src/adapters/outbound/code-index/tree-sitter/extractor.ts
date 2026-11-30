import { extname } from 'node:path';
import Parser from 'web-tree-sitter';
import type { LLMFileAnalysis } from '../../../../domain/code/interfaces/index.js';
import { extractCalls } from './call-extractor.js';
import type { TreeSitterResult } from './interfaces/extraction.js';
import { createParser, getGrammarForExtension, isExtractable } from './languages.js';
import { extractImportsAndRefs } from './utils/imports.js';
import { extractSymbols } from './utils/symbols.js';

// ─── Main Extractor ──────────────────────────────────────────────

export class TreeSitterExtractor {
  private parsers = new Map<string, Parser>();

  /**
   * Extract structural information from a source file.
   * Returns { supported: false } if the file extension isn't recognized,
   * allowing the caller to fall back to LLM analysis.
   */
  async extract(filePath: string, content: string): Promise<TreeSitterResult> {
    const ext = extname(filePath).replace(/^\./, '').toLowerCase();
    const grammarInfo = getGrammarForExtension(ext);

    if (!grammarInfo) {
      return { supported: false, language: ext, analysis: {} };
    }

    const { wasmFile, language } = grammarInfo;

    if (!isExtractable(language)) {
      return {
        supported: false,
        language,
        analysis: { language },
      };
    }

    const parser = await this.getParser(wasmFile);
    const tree = parser.parse(content);

    try {
      const symbols = extractSymbols(tree.rootNode, language, content);
      const { internalDeps, externalDeps, allDeps, references } = extractImportsAndRefs(
        tree.rootNode,
        language,
        content,
        filePath,
      );

      // Call-graph: capture call sites whose callee is a name we know in this
      // file (locally defined or imported). Merged into the import references
      // so they flow through the same `symbol_references` persistence path.
      const knownNames = new Set<string>();
      for (const s of symbols) knownNames.add(s.name);
      for (const r of references) knownNames.add(r.symbol_name);
      const callRefs = extractCalls(tree.rootNode, language, knownNames);

      const analysis: Partial<LLMFileAnalysis> = {
        language,
        symbols,
        references: references.concat(callRefs),
        dependencies: allDeps,
        internal_deps: internalDeps,
        external_deps: externalDeps,
        // Fields that still need LLM:
        // summary, concepts, notes, complexity, layer, is_entry_point, is_test, is_generated
      };

      return { supported: true, language, analysis };
    } finally {
      tree.delete();
    }
  }

  /** Release all parser instances. */
  dispose(): void {
    for (const parser of this.parsers.values()) {
      parser.delete();
    }
    this.parsers.clear();
  }

  // ─── Private ─────────────────────────────────────────────────

  private async getParser(wasmFile: string): Promise<Parser> {
    const cached = this.parsers.get(wasmFile);
    if (cached) return cached;
    const parser = await createParser(wasmFile);
    this.parsers.set(wasmFile, parser);
    return parser;
  }
}
export type { TreeSitterResult } from './interfaces/extraction.js';
