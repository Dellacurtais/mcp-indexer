import Parser from 'web-tree-sitter';
import type { LLMSymbol, SymbolKind } from '../../../../../domain/code/interfaces/index.js';
import { buildConstant, isConstantDeclaration } from './constants.js';
import { getSymbolNodesForLanguage } from './language-nodes.js';
import {
  buildSignature,
  getExtends,
  getImplements,
  getLeadingComment,
  getParameters,
  getReturnType,
  inferTags,
} from './signatures.js';

/**
 * Walk the AST to extract symbols.
 * Uses the language-specific node type map to identify symbol definitions.
 */
export function extractSymbols(rootNode: Parser.SyntaxNode, language: string, content: string): LLMSymbol[] {
  const symbolNodes = getSymbolNodesForLanguage(language);
  const symbols: LLMSymbol[] = [];
  const lines = content.split('\n');

  // Track nesting depth to skip inline arrow functions and local constants
  const walk = (node: Parser.SyntaxNode, parentName: string | null, depth: number) => {
    const kind = symbolNodes[node.type];

    if (kind) {
      // Skip arrow functions that are nested inside expressions (callbacks, .find(), .map(), etc.)
      // Only capture arrow_function if it's assigned to a variable at top/class level
      if (node.type === 'arrow_function' && depth > 0) {
        return; // Skip inline/callback arrow functions
      }

      const sym = buildSymbol(node, kind, language, parentName, lines);
      if (sym) {
        symbols.push(sym);
        // Recurse into class/interface bodies for nested symbols
        if (kind === 'class' || kind === 'interface' || kind === 'module' || kind === 'namespace') {
          for (const child of node.namedChildren) {
            walk(child, sym.name, 1);
          }
          return; // Don't double-walk children
        }
        // Don't recurse deeper into function/method bodies for symbol extraction
        return;
      }
    }

    // Handle variable/constant declarations (TS/JS) — only at top level or class body level
    if (depth <= 1 && isConstantDeclaration(node, language)) {
      const sym = buildConstant(node, language, parentName, lines);
      if (sym) symbols.push(sym);
      return; // Don't recurse into const value
    }

    // Recurse into children for top-level exploration
    for (const child of node.namedChildren) {
      walk(child, parentName, depth);
    }
  };

  walk(rootNode, null, 0);
  return symbols;
}

/** Build an LLMSymbol from an AST node. */
export function buildSymbol(
  node: Parser.SyntaxNode,
  kind: SymbolKind,
  language: string,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  const name = getSymbolName(node, language);
  if (!name) return null;

  const line = node.startPosition.row + 1; // 1-indexed
  const endLine = node.endPosition.row + 1;
  const col = node.startPosition.column + 1; // 1-based, Monaco-compatible
  const modifiers = getModifiers(node, language);
  const signature = buildSignature(node, kind, name, language);
  const params = getParameters(node, language);
  const returnType = getReturnType(node, language);
  const extendsFrom = getExtends(node, language);
  const implementsList = getImplements(node, language);
  const comment = getLeadingComment(node, lines);
  const tags = inferTags(name, kind, modifiers, node, language);

  return {
    name,
    kind,
    signature,
    parent: parentName,
    extends_from: extendsFrom || undefined,
    implements_list: implementsList.length > 0 ? implementsList : undefined,
    modifiers,
    return_type: returnType,
    parameters: params,
    line,
    end_line: endLine,
    col,
    exported: computeExported(language, modifiers, parentName, name),
    comment,
    tags,
  } as LLMSymbol & { end_line: number };
}

/**
 * Per-language visibility — honest semantics, biased toward INCLUDE when a
 * language has no explicit export concept (better to over-offer in
 * completion than hide real API surface).
 */
export function computeExported(
  language: string,
  modifiers: string[],
  parent: string | null,
  name: string,
): boolean {
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
      return modifiers.includes('export') || modifiers.includes('default');
    case 'python':
      return parent === null && !name.startsWith('_');
    case 'go':
      return /^[A-Z]/.test(name); // the language rule itself
    case 'rust':
      // Covers `pub`, `pub(crate)`, `pub(super)` and the legacy 'export' tag.
      return modifiers.some((m) => m.startsWith('pub')) || modifiers.includes('export');
    case 'php':
      // PHP members default to public; only explicit private/protected hide.
      return parent === null ? true : !modifiers.includes('private') && !modifiers.includes('protected');
    case 'java':
    case 'csharp':
    case 'kotlin':
    case 'swift':
      return modifiers.includes('public') || modifiers.includes('open');
    case 'css':
    case 'html':
    case 'vue':
      return false;
    default:
      return parent === null;
  }
}

/** Extract symbol name from node based on language conventions. */
export function getSymbolName(node: Parser.SyntaxNode, language: string): string | null {
  // CSS family — symbol name comes from the selector text or the at-rule name.
  if (language === 'css') {
    if (node.type === 'rule_set') {
      const selectors = node.namedChildren.find((c) => c.type === 'selectors');
      const text = (selectors ?? node.firstNamedChild)?.text ?? '';
      const trimmed = text.split('\n')[0]?.trim() ?? '';
      if (!trimmed) return null;
      return trimmed.length > 80 ? trimmed.slice(0, 77) + '...' : trimmed;
    }
    if (node.type === 'at_rule' || node.type === 'keyframes_statement') {
      // Examples: "@mixin name(args)", "@keyframes spin", "@media (max-width: 600px)".
      // First line minus leading whitespace, capped.
      const first = node.text.split('\n')[0]?.trim() ?? '';
      if (!first) return null;
      // Strip trailing "{" or ";" so "@mixin foo { … }" reads "@mixin foo".
      const cleaned = first.replace(/\s*\{$/, '').replace(/;\s*$/, '');
      return cleaned.length > 80 ? cleaned.slice(0, 77) + '...' : cleaned;
    }
  }

  // HTML / Vue / Svelte — prefer id="...", fall back to a custom/named tag.
  // Generic <div>/<span> with no id are filtered out (return null) to avoid
  // dumping every node in a template into the skeleton.
  if (language === 'html' || language === 'vue') {
    if (node.type === 'script_element') return '<script>';
    if (node.type === 'style_element') return '<style>';
    if (node.type === 'element') {
      const startTag = node.namedChildren.find(
        (c) => c.type === 'start_tag' || c.type === 'self_closing_tag',
      );
      if (!startTag) return null;
      const tagNameNode = startTag.namedChildren.find((c) => c.type === 'tag_name');
      const tagName = tagNameNode?.text ?? '';
      // Look for id="..." attribute
      let idValue: string | null = null;
      for (const attr of startTag.namedChildren.filter((c) => c.type === 'attribute')) {
        const an = attr.namedChildren.find((c) => c.type === 'attribute_name');
        if (an?.text === 'id') {
          const av = attr.namedChildren.find(
            (c) => c.type === 'quoted_attribute_value' || c.type === 'attribute_value',
          );
          const inner = av?.namedChildren.find((c) => c.type === 'attribute_value');
          idValue = (inner ?? av)?.text?.replace(/^["']|["']$/g, '') ?? null;
          break;
        }
      }
      if (idValue) return `${tagName}#${idValue}`;
      // Surface only custom/named elements (with hyphen — Web Components,
      // Angular components, Vue components) and known structural tags.
      const STRUCTURAL = new Set([
        'header',
        'main',
        'footer',
        'nav',
        'section',
        'article',
        'aside',
        'form',
        'router-outlet',
      ]);
      if (tagName.includes('-') || STRUCTURAL.has(tagName)) return `<${tagName}>`;
      return null; // <div>, <span>, etc. without id — skip
    }
  }

  // Most languages use a 'name' field
  const nameNode = node.childForFieldName('name');
  if (nameNode) return nameNode.text;

  // Some languages use 'declarator' (C/C++)
  const declNode = node.childForFieldName('declarator');
  if (declNode) {
    const innerName = declNode.childForFieldName('name');
    return innerName?.text ?? declNode.text.split('(')[0]?.trim() ?? null;
  }

  // Fallback: first named child with identifier-like type
  for (const child of node.namedChildren) {
    if (child.type === 'identifier' || child.type === 'type_identifier' || child.type === 'name') {
      return child.text;
    }
  }

  return null;
}

/** Get modifier keywords (export, async, static, public, etc.). */
export function getModifiers(node: Parser.SyntaxNode, language: string): string[] {
  const mods: string[] = [];

  // Check parent for export_statement (TS/JS)
  if (['typescript', 'tsx', 'javascript'].includes(language)) {
    if (node.parent?.type === 'export_statement') {
      mods.push('export');
      if (node.parent.children.some((c) => c.type === 'default')) {
        mods.push('default');
      }
    }
  }

  // Walk children for modifier keywords
  for (const child of node.children) {
    if (!child.isNamed && isModifierKeyword(child.type, language)) {
      mods.push(child.type);
    }
    // Some languages use modifier nodes
    if (child.type === 'modifiers' || child.type === 'modifier') {
      mods.push(...child.text.split(/\s+/).filter(Boolean));
    }
    // Shared node type with per-language TEXT: Rust `pub`/`pub(crate)`,
    // PHP `private`/`protected`/`public` — push the actual keyword.
    if (child.type === 'visibility_modifier') mods.push(child.text.trim());
    // TS/JS: async keyword
    if (child.type === 'async') mods.push('async');
  }

  // Check node text for common patterns
  const firstLine = node.text.split('\n')[0] ?? '';
  if (['typescript', 'tsx', 'javascript'].includes(language)) {
    if (firstLine.includes('abstract ')) mods.push('abstract');
  }

  return [...new Set(mods)];
}

export function isModifierKeyword(type: string, language: string): boolean {
  const modKeywords: Record<string, Set<string>> = {
    java: new Set([
      'public',
      'private',
      'protected',
      'static',
      'final',
      'abstract',
      'synchronized',
      'native',
      'default',
    ]),
    csharp: new Set([
      'public',
      'private',
      'protected',
      'internal',
      'static',
      'abstract',
      'virtual',
      'override',
      'sealed',
      'async',
      'readonly',
    ]),
    kotlin: new Set([
      'public',
      'private',
      'protected',
      'internal',
      'open',
      'abstract',
      'override',
      'suspend',
      'inline',
      'data',
      'sealed',
    ]),
    swift: new Set([
      'public',
      'private',
      'internal',
      'open',
      'static',
      'class',
      'override',
      'final',
      'mutating',
      'async',
    ]),
  };
  return modKeywords[language]?.has(type) ?? false;
}
