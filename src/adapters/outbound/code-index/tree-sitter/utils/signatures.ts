import Parser from 'web-tree-sitter';
import type { SymbolKind } from '../../../../../domain/code/interfaces/index.js';

/** Build a human-readable signature for the symbol. */
export function buildSignature(
  node: Parser.SyntaxNode,
  kind: SymbolKind,
  name: string,
  language: string,
): string {
  // For functions/methods, extract up to first '{' or ':'
  if (kind === 'function' || kind === 'method') {
    const firstLine = node.text.split('\n')[0] ?? '';
    // Trim body start
    const sig = firstLine.replace(/\{.*$/, '').replace(/:\s*$/, '').trim();
    return sig.length > 200 ? sig.slice(0, 200) + '...' : sig;
  }

  // For classes/interfaces, extract the declaration line
  if (kind === 'class' || kind === 'interface') {
    const firstLine = node.text.split('\n')[0] ?? '';
    return firstLine.replace(/\{.*$/, '').trim().slice(0, 200);
  }

  // For types/enums, use first line
  const firstLine = node.text.split('\n')[0] ?? '';
  return firstLine
    .replace(/[{=].*$/, '')
    .trim()
    .slice(0, 200);
}

/** Extract parameter list as a string. */
export function getParameters(node: Parser.SyntaxNode, language: string): string | null {
  // Look for formal_parameters, parameters, parameter_list fields
  const paramFields = ['parameters', 'formal_parameters', 'parameter_list'];
  for (const field of paramFields) {
    const paramNode = node.childForFieldName(field);
    if (paramNode) {
      // Strip outer parens
      const text = paramNode.text.replace(/^\(/, '').replace(/\)$/, '').trim();
      return text || null;
    }
  }

  // Fallback: look for child node types
  for (const child of node.namedChildren) {
    if (['formal_parameters', 'parameters', 'parameter_list', 'function_parameters'].includes(child.type)) {
      const text = child.text.replace(/^\(/, '').replace(/\)$/, '').trim();
      return text || null;
    }
  }

  return null;
}

/** Extract return type annotation. */
export function getReturnType(node: Parser.SyntaxNode, language: string): string | null {
  // TS/JS: type_annotation or return_type field
  const retNode = node.childForFieldName('return_type') ?? node.childForFieldName('type');
  if (retNode) {
    return retNode.text.replace(/^:\s*/, '').trim();
  }

  // Look for type_annotation child
  for (const child of node.namedChildren) {
    if (child.type === 'type_annotation' && child.previousNamedSibling?.type !== 'identifier') {
      return child.text.replace(/^:\s*/, '').trim();
    }
  }

  // Go: result field
  const result = node.childForFieldName('result');
  if (result) return result.text;

  // Rust: return_type field
  const rustRet = node.childForFieldName('return_type');
  if (rustRet) return rustRet.text.replace(/^->\s*/, '').trim();

  return null;
}

export function isTypeNode(t: string): boolean {
  return (
    t === 'type_identifier' ||
    t === 'identifier' ||
    t === 'generic_type' ||
    t === 'nested_type_identifier' ||
    t === 'member_expression'
  );
}

/**
 * Locate a TS heritage clause. In tree-sitter-typescript, `extends_clause` and
 * `implements_clause` are nested inside a `class_heritage` wrapper (not bare
 * children of the class) — the old code looked one level too shallow, so an
 * `implements`-only class fell back to raw heritage text ("implements X").
 */
export function findHeritageClause(node: Parser.SyntaxNode, clauseType: string): Parser.SyntaxNode | null {
  for (const child of node.namedChildren) {
    if (child.type === clauseType) return child;
    if (child.type === 'class_heritage') {
      const inner = child.namedChildren.find((c) => c.type === clauseType);
      if (inner) return inner;
    }
  }
  return null;
}

/** Get extends clause for classes. */
export function getExtends(node: Parser.SyntaxNode, language: string): string | null {
  // TS: the superclass lives in an `extends_clause` (under `class_heritage`).
  const extendsClause = findHeritageClause(node, 'extends_clause');
  if (extendsClause) {
    const typeNode = extendsClause.namedChildren.find((c) => isTypeNode(c.type));
    return typeNode?.text ?? extendsClause.text.replace(/^extends\s+/, '').trim();
  }

  // JS: `class_heritage` directly wraps the superclass expression (no clause
  // wrapper). In TS its children are extends/implements clauses — not type
  // nodes — so this never mis-fires on an implements-only class.
  for (const child of node.namedChildren) {
    if (child.type === 'class_heritage') {
      const direct = child.namedChildren.find((c) => isTypeNode(c.type));
      if (direct) return direct.text;
    }
  }

  // Java/Kotlin: superclass
  const superNode = node.childForFieldName('superclass');
  if (superNode) return superNode.text;

  // Rust impl: trait
  if (node.type === 'impl_item') {
    const traitNode = node.childForFieldName('trait');
    if (traitNode) return traitNode.text;
  }

  return null;
}

/** Get implements clause for classes. */
export function getImplements(node: Parser.SyntaxNode, language: string): string[] {
  const impls: string[] = [];

  // TS: `implements_clause` (nested under `class_heritage`) → its type children.
  const implementsClause = findHeritageClause(node, 'implements_clause');
  if (implementsClause) {
    for (const typeNode of implementsClause.namedChildren) {
      if (isTypeNode(typeNode.type)) impls.push(typeNode.text);
    }
  }

  // Java: interfaces field
  const ifaces = node.childForFieldName('interfaces');
  if (ifaces) {
    for (const child of ifaces.namedChildren) {
      if (child.type === 'type_identifier' || child.type === 'type_list') {
        impls.push(child.text);
      }
    }
  }

  return impls;
}

/** Get the comment immediately preceding a node. */
export function getLeadingComment(node: Parser.SyntaxNode, lines: string[]): string | null {
  // Look at previous sibling for comment nodes
  let prev = node.previousNamedSibling;
  if (!prev) {
    // Check for non-named comment siblings
    prev = node.previousSibling;
  }

  if (
    prev &&
    (prev.type === 'comment' ||
      prev.type === 'line_comment' ||
      prev.type === 'block_comment' ||
      prev.type === 'doc_comment')
  ) {
    const text = prev.text
      .replace(/^\/\*\*?\s*/, '')
      .replace(/\*\/\s*$/, '')
      .replace(/^\/\/\s*/gm, '')
      .replace(/^\s*\*\s?/gm, '')
      .trim();
    // Take first 2 lines as comment
    const twoLines = text.split('\n').slice(0, 2).join(' ').trim();
    return twoLines.length > 200 ? twoLines.slice(0, 200) + '...' : twoLines || null;
  }

  // Check line before node for inline comment
  const prevLineIdx = node.startPosition.row - 1;
  if (prevLineIdx >= 0 && prevLineIdx < lines.length) {
    const prevLine = lines[prevLineIdx].trim();
    if (prevLine.startsWith('//') || prevLine.startsWith('#')) {
      return (
        prevLine
          .replace(/^\/\/\s*/, '')
          .replace(/^#\s*/, '')
          .trim() || null
      );
    }
  }

  return null;
}

/** Infer tags based on naming conventions and context. */
export function inferTags(
  name: string,
  kind: SymbolKind,
  modifiers: string[],
  node: Parser.SyntaxNode,
  language: string,
): string[] {
  const tags: string[] = [];
  const lower = name.toLowerCase();

  if (modifiers.includes('export') || modifiers.includes('public')) tags.push('exported');
  if (modifiers.includes('async') || modifiers.includes('suspend')) tags.push('async');
  if (modifiers.includes('static')) tags.push('static');
  if (modifiers.includes('abstract')) tags.push('abstract');

  // Naming convention tags
  if (/^(test_|test|it|describe|spec)/.test(lower) || /\.(test|spec)\.(ts|js|py)$/.test(lower)) {
    tags.push('test');
  }
  if (/^(handle|on[A-Z])/.test(name)) tags.push('handler');
  if (/^(get|fetch|load|read)/.test(name)) tags.push('getter');
  if (/^(set|save|write|update|create|delete|remove)/.test(name)) tags.push('mutator');
  if (/^(is|has|can|should|check|validate)/.test(name)) tags.push('predicate');
  if (/middleware|interceptor/i.test(name)) tags.push('middleware');
  if (/route|controller|handler|endpoint/i.test(name)) tags.push('route');
  if (/hook|use[A-Z]/.test(name)) tags.push('hook');
  if (/util|helper|format|parse|convert|transform/i.test(name)) tags.push('utility');
  if (lower === 'main' || lower === 'index' || lower === 'app' || lower === 'server') {
    tags.push('entry-point');
  }

  return [...new Set(tags)];
}
