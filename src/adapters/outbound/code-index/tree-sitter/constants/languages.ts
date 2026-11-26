import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import type { GrammarInfo } from '../interfaces/languages.js';
import { resolve } from 'node:path';

export const require = createRequire(import.meta.url);

/**
 * Maps file extensions to grammar info.
 * Extensions are lowercase without the dot.
 */
export const EXTENSION_MAP: Record<string, GrammarInfo> = {
  // TypeScript
  ts: { wasmFile: 'tree-sitter-typescript.wasm', language: 'typescript' },
  tsx: { wasmFile: 'tree-sitter-tsx.wasm', language: 'tsx' },
  mts: { wasmFile: 'tree-sitter-typescript.wasm', language: 'typescript' },
  cts: { wasmFile: 'tree-sitter-typescript.wasm', language: 'typescript' },
  // JavaScript
  js: { wasmFile: 'tree-sitter-javascript.wasm', language: 'javascript' },
  jsx: { wasmFile: 'tree-sitter-javascript.wasm', language: 'javascript' },
  mjs: { wasmFile: 'tree-sitter-javascript.wasm', language: 'javascript' },
  cjs: { wasmFile: 'tree-sitter-javascript.wasm', language: 'javascript' },
  // Python
  py: { wasmFile: 'tree-sitter-python.wasm', language: 'python' },
  pyi: { wasmFile: 'tree-sitter-python.wasm', language: 'python' },
  // Go
  go: { wasmFile: 'tree-sitter-go.wasm', language: 'go' },
  // Rust
  rs: { wasmFile: 'tree-sitter-rust.wasm', language: 'rust' },
  // Java
  java: { wasmFile: 'tree-sitter-java.wasm', language: 'java' },
  // C#
  cs: { wasmFile: 'tree-sitter-c_sharp.wasm', language: 'csharp' },
  // Kotlin
  kt: { wasmFile: 'tree-sitter-kotlin.wasm', language: 'kotlin' },
  kts: { wasmFile: 'tree-sitter-kotlin.wasm', language: 'kotlin' },
  // Swift
  swift: { wasmFile: 'tree-sitter-swift.wasm', language: 'swift' },
  // Ruby
  rb: { wasmFile: 'tree-sitter-ruby.wasm', language: 'ruby' },
  // PHP
  php: { wasmFile: 'tree-sitter-php.wasm', language: 'php' },
  // C / C++
  c: { wasmFile: 'tree-sitter-c.wasm', language: 'c' },
  h: { wasmFile: 'tree-sitter-c.wasm', language: 'c' },
  cpp: { wasmFile: 'tree-sitter-cpp.wasm', language: 'cpp' },
  cc: { wasmFile: 'tree-sitter-cpp.wasm', language: 'cpp' },
  cxx: { wasmFile: 'tree-sitter-cpp.wasm', language: 'cpp' },
  hpp: { wasmFile: 'tree-sitter-cpp.wasm', language: 'cpp' },
  hh: { wasmFile: 'tree-sitter-cpp.wasm', language: 'cpp' },
  // Bash
  sh: { wasmFile: 'tree-sitter-bash.wasm', language: 'bash' },
  bash: { wasmFile: 'tree-sitter-bash.wasm', language: 'bash' },
  zsh: { wasmFile: 'tree-sitter-bash.wasm', language: 'bash' },
  // Data / Config
  json: { wasmFile: 'tree-sitter-json.wasm', language: 'json' },
  yaml: { wasmFile: 'tree-sitter-yaml.wasm', language: 'yaml' },
  yml: { wasmFile: 'tree-sitter-yaml.wasm', language: 'yaml' },
  toml: { wasmFile: 'tree-sitter-toml.wasm', language: 'toml' },
  // Web
  html: { wasmFile: 'tree-sitter-html.wasm', language: 'html' },
  htm: { wasmFile: 'tree-sitter-html.wasm', language: 'html' },
  css: { wasmFile: 'tree-sitter-css.wasm', language: 'css' },
  // SCSS / Sass / Less / Stylus reuse the CSS grammar — tree-sitter is
  // error-tolerant, so SCSS-only constructs (nested selectors, @mixin,
  // parent &) appear as ERROR nodes but top-level rule_set / at_rule
  // continue to parse. Good enough for skeleton purposes; a dedicated
  // SCSS wasm can replace this later if precision becomes an issue.
  scss: { wasmFile: 'tree-sitter-css.wasm', language: 'css' },
  sass: { wasmFile: 'tree-sitter-css.wasm', language: 'css' },
  less: { wasmFile: 'tree-sitter-css.wasm', language: 'css' },
  styl: { wasmFile: 'tree-sitter-css.wasm', language: 'css' },
  vue: { wasmFile: 'tree-sitter-vue.wasm', language: 'vue' },
  // Other
  dart: { wasmFile: 'tree-sitter-dart.wasm', language: 'dart' },
  scala: { wasmFile: 'tree-sitter-scala.wasm', language: 'scala' },
  lua: { wasmFile: 'tree-sitter-lua.wasm', language: 'lua' },
  zig: { wasmFile: 'tree-sitter-zig.wasm', language: 'zig' },
  sol: { wasmFile: 'tree-sitter-solidity.wasm', language: 'solidity' },
};

/**
 * Languages that have full symbol extraction support (queries written).
 * Others can still be parsed for basic structure but won't extract symbols.
 */
export const EXTRACTABLE_LANGUAGES = new Set([
  'typescript',
  'tsx',
  'javascript',
  'python',
  'go',
  'rust',
  'java',
  'csharp',
  'kotlin',
  'ruby',
  'cpp',
  'c',
  'php',
  'swift',
  // Web markup / styles — selectors and elements as symbols.
  'css',
  'html',
  'vue',
]);

// Resolve WASM assets from the installed packages directly (layout-independent:
// works under tsx from src/, compiled dist/, and any node_modules hoisting),
// rather than a hardcoded "../../../node_modules" path relative to this file.
export const webTreeSitterWasm = resolve(dirname(require.resolve('web-tree-sitter')), 'tree-sitter.wasm');

export const treeSitterWasmsOut = resolve(dirname(require.resolve('tree-sitter-wasms/package.json')), 'out');
