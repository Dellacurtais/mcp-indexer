import type { SymbolKind } from '../../../../../domain/code/interfaces/index.js';

// ─── Node type → SymbolKind mapping (per language family) ────────

/** TypeScript / JavaScript / TSX node types that represent symbols. */
export const TS_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_declaration: 'function',
  generator_function_declaration: 'function',
  arrow_function: 'function',
  method_definition: 'method',
  class_declaration: 'class',
  abstract_class_declaration: 'class',
  interface_declaration: 'interface',
  enum_declaration: 'enum',
  type_alias_declaration: 'type',
  module: 'module',
  // variable declarations handled separately (lexical_declaration / variable_declaration)
};

export const PY_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_definition: 'function',
  class_definition: 'class',
};

export const GO_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_declaration: 'function',
  method_declaration: 'method',
  type_declaration: 'type',
};

export const RUST_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_item: 'function',
  impl_item: 'class',
  struct_item: 'class',
  enum_item: 'enum',
  trait_item: 'interface',
  type_item: 'type',
  mod_item: 'module',
};

export const JAVA_SYMBOL_NODES: Record<string, SymbolKind> = {
  method_declaration: 'method',
  constructor_declaration: 'method',
  class_declaration: 'class',
  interface_declaration: 'interface',
  enum_declaration: 'enum',
  record_declaration: 'class',
  annotation_type_declaration: 'interface',
};

export const CSHARP_SYMBOL_NODES: Record<string, SymbolKind> = {
  method_declaration: 'method',
  constructor_declaration: 'method',
  class_declaration: 'class',
  interface_declaration: 'interface',
  enum_declaration: 'enum',
  struct_declaration: 'class',
  record_declaration: 'class',
  namespace_declaration: 'namespace',
};

export const KOTLIN_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_declaration: 'function',
  class_declaration: 'class',
  object_declaration: 'class',
  interface_declaration: 'interface',
};

export const RUBY_SYMBOL_NODES: Record<string, SymbolKind> = {
  method: 'method',
  singleton_method: 'method',
  class: 'class',
  module: 'module',
};

export const CPP_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_definition: 'function',
  class_specifier: 'class',
  struct_specifier: 'class',
  enum_specifier: 'enum',
  namespace_definition: 'namespace',
};

export const PHP_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_definition: 'function',
  method_declaration: 'method',
  class_declaration: 'class',
  interface_declaration: 'interface',
  trait_declaration: 'class',
  enum_declaration: 'enum',
};

export const SWIFT_SYMBOL_NODES: Record<string, SymbolKind> = {
  function_declaration: 'function',
  class_declaration: 'class',
  struct_declaration: 'class',
  enum_declaration: 'enum',
  protocol_declaration: 'interface',
};

/**
 * CSS family (also reused for SCSS/Sass/Less/Stylus via the CSS wasm).
 * Each rule_set is a "class" symbol whose name is the selector text;
 * at-rules (mixins, keyframes, media queries) become "function"-kind
 * entries so the skeleton groups them visibly. SCSS-only constructs
 * (parent `&`, nested rules, `@mixin`) appear inside ERROR nodes but
 * top-level rule_sets keep parsing — error-tolerance is the point here.
 */
export const CSS_SYMBOL_NODES: Record<string, SymbolKind> = {
  rule_set: 'class',
  at_rule: 'function',
  keyframes_statement: 'function',
};

/**
 * HTML / Vue / Svelte. Most `element` nodes are noise (every <div> is one),
 * so getSymbolName filters down to elements with `id=...` or named/custom
 * tags worth surfacing. Top-level <script> and <style> blocks always
 * appear as separate symbols so the agent sees the file's structure.
 */
export const HTML_SYMBOL_NODES: Record<string, SymbolKind> = {
  element: 'class',
  script_element: 'function',
  style_element: 'function',
};

/** Import node types per language family. */
export const IMPORT_NODES: Record<string, string[]> = {
  typescript: ['import_statement', 'import_clause', 'export_statement'],
  tsx: ['import_statement', 'import_clause', 'export_statement'],
  javascript: ['import_statement', 'import_clause', 'export_statement'],
  python: ['import_statement', 'import_from_statement'],
  go: ['import_declaration'],
  rust: ['use_declaration', 'extern_crate_declaration'],
  java: ['import_declaration'],
  csharp: ['using_directive'],
  kotlin: ['import_header'],
  ruby: ['call'], // require/require_relative
  cpp: ['preproc_include'],
  c: ['preproc_include'],
  php: ['namespace_use_declaration'],
  swift: ['import_declaration'],
};
