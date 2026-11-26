import type { SymbolKind } from '../../../../../domain/code/interfaces/index.js';
import {
  CPP_SYMBOL_NODES,
  CSHARP_SYMBOL_NODES,
  CSS_SYMBOL_NODES,
  GO_SYMBOL_NODES,
  HTML_SYMBOL_NODES,
  JAVA_SYMBOL_NODES,
  KOTLIN_SYMBOL_NODES,
  PHP_SYMBOL_NODES,
  PY_SYMBOL_NODES,
  RUBY_SYMBOL_NODES,
  RUST_SYMBOL_NODES,
  SWIFT_SYMBOL_NODES,
  TS_SYMBOL_NODES,
} from '../constants/language-nodes.js';
export {
  CPP_SYMBOL_NODES,
  CSHARP_SYMBOL_NODES,
  CSS_SYMBOL_NODES,
  GO_SYMBOL_NODES,
  HTML_SYMBOL_NODES,
  IMPORT_NODES,
  JAVA_SYMBOL_NODES,
  KOTLIN_SYMBOL_NODES,
  PHP_SYMBOL_NODES,
  PY_SYMBOL_NODES,
  RUBY_SYMBOL_NODES,
  RUST_SYMBOL_NODES,
  SWIFT_SYMBOL_NODES,
  TS_SYMBOL_NODES,
} from '../constants/language-nodes.js';

export function getSymbolNodesForLanguage(lang: string): Record<string, SymbolKind> {
  switch (lang) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
      return TS_SYMBOL_NODES;
    case 'python':
      return PY_SYMBOL_NODES;
    case 'go':
      return GO_SYMBOL_NODES;
    case 'rust':
      return RUST_SYMBOL_NODES;
    case 'java':
      return JAVA_SYMBOL_NODES;
    case 'csharp':
      return CSHARP_SYMBOL_NODES;
    case 'kotlin':
      return KOTLIN_SYMBOL_NODES;
    case 'ruby':
      return RUBY_SYMBOL_NODES;
    case 'cpp':
    case 'c':
      return CPP_SYMBOL_NODES;
    case 'php':
      return PHP_SYMBOL_NODES;
    case 'swift':
      return SWIFT_SYMBOL_NODES;
    case 'css':
      return CSS_SYMBOL_NODES;
    case 'html':
    case 'vue':
      return HTML_SYMBOL_NODES;
    default:
      return {};
  }
}
