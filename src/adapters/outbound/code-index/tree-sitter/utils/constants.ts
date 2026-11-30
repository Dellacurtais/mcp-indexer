import Parser from 'web-tree-sitter';
import type { LLMSymbol, SymbolKind } from '../../../../../domain/code/interfaces/index.js';
import { getLeadingComment, getParameters, getReturnType, inferTags } from './signatures.js';
import { computeExported, getModifiers } from './symbols.js';

/** Check if a node represents a constant/variable declaration. */
export function isConstantDeclaration(node: Parser.SyntaxNode, language: string): boolean {
  if (['typescript', 'tsx', 'javascript'].includes(language)) {
    return node.type === 'lexical_declaration' || node.type === 'variable_declaration';
  }
  if (language === 'go') {
    return node.type === 'const_declaration' || node.type === 'var_declaration';
  }
  if (language === 'rust') {
    return node.type === 'const_item' || node.type === 'static_item';
  }
  if (language === 'python') {
    // Python top-level assignments with UPPER_CASE names
    return node.type === 'expression_statement' && node.namedChildren[0]?.type === 'assignment';
  }
  return false;
}

/** Build an LLMSymbol for a constant/variable declaration. */
export function buildConstant(
  node: Parser.SyntaxNode,
  language: string,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  if (['typescript', 'tsx', 'javascript'].includes(language)) {
    return buildTsConstant(node, parentName, lines);
  }
  if (language === 'go') {
    return buildGoConstant(node, parentName, lines);
  }
  if (language === 'rust') {
    return buildRustConstant(node, parentName, lines);
  }
  if (language === 'python') {
    return buildPyConstant(node, parentName, lines);
  }
  return null;
}

export function buildTsConstant(
  node: Parser.SyntaxNode,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  // lexical_declaration → variable_declarator → name + value
  const declarator = node.namedChildren.find((c) => c.type === 'variable_declarator');
  if (!declarator) return null;

  const nameNode = declarator.childForFieldName('name');
  if (!nameNode) return null;
  const name = nameNode.text;

  // Skip non-exported or small declarations inside functions
  if (parentName !== null) return null;

  // Determine if this is an arrow function assigned to a const
  const value = declarator.childForFieldName('value');
  if (value && (value.type === 'arrow_function' || value.type === 'function_expression')) {
    const params = getParameters(value, 'typescript');
    const returnType = getReturnType(value, 'typescript');
    const modifiers = getModifiers(node, 'typescript');
    return {
      name,
      kind: 'function',
      signature: node.text.split('\n')[0]?.replace(/\{.*$/, '').trim().slice(0, 200) ?? name,
      parent: parentName,
      modifiers,
      return_type: returnType,
      parameters: params,
      line: node.startPosition.row + 1,
      end_line: node.endPosition.row + 1,
      col: node.startPosition.column + 1,
      exported: computeExported('typescript', modifiers, parentName, name),
      comment: getLeadingComment(node, lines),
      tags: inferTags(name, 'function', modifiers, node, 'typescript'),
    } as LLMSymbol & { end_line: number };
  }

  // Regular constant
  const isConst = node.text.startsWith('const ');
  const kind: SymbolKind = isConst ? 'constant' : 'variable';
  const modifiers = getModifiers(node, 'typescript');

  return {
    name,
    kind,
    signature: node.text.split('\n')[0]?.trim().slice(0, 200) ?? name,
    parent: parentName,
    modifiers,
    return_type: null,
    parameters: null,
    line: node.startPosition.row + 1,
    end_line: node.endPosition.row + 1,
    col: node.startPosition.column + 1,
    exported: computeExported('typescript', modifiers, parentName, name),
    comment: getLeadingComment(node, lines),
    tags: inferTags(name, kind, modifiers, node, 'typescript'),
  } as LLMSymbol & { end_line: number };
}

export function buildGoConstant(
  node: Parser.SyntaxNode,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  const spec = node.namedChildren.find((c) => c.type === 'const_spec' || c.type === 'var_spec');
  if (!spec) return null;
  const nameNode = spec.childForFieldName('name');
  if (!nameNode) return null;
  const name = nameNode.text;
  const kind: SymbolKind = node.type === 'const_declaration' ? 'constant' : 'variable';
  return {
    name,
    kind,
    signature: node.text.split('\n')[0]?.trim().slice(0, 200) ?? name,
    parent: parentName,
    modifiers: name[0] === name[0].toUpperCase() ? ['export'] : [],
    return_type: null,
    parameters: null,
    line: node.startPosition.row + 1,
    end_line: node.endPosition.row + 1,
    col: node.startPosition.column + 1,
    exported: computeExported('go', [], parentName, name),
    comment: getLeadingComment(node, lines),
    tags: [],
  } as LLMSymbol & { end_line: number };
}

export function buildRustConstant(
  node: Parser.SyntaxNode,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  const nameNode = node.childForFieldName('name');
  if (!nameNode) return null;
  const name = nameNode.text;
  const kind: SymbolKind = node.type === 'const_item' ? 'constant' : 'variable';
  const modifiers: string[] = [];
  if (node.children.some((c) => c.type === 'pub' || c.type === 'visibility_modifier')) modifiers.push('pub');
  return {
    name,
    kind,
    signature: node.text.split('\n')[0]?.trim().slice(0, 200) ?? name,
    parent: parentName,
    modifiers,
    return_type: null,
    parameters: null,
    line: node.startPosition.row + 1,
    end_line: node.endPosition.row + 1,
    col: node.startPosition.column + 1,
    exported: computeExported('rust', modifiers, parentName, name),
    comment: getLeadingComment(node, lines),
    tags: [],
  } as LLMSymbol & { end_line: number };
}

export function buildPyConstant(
  node: Parser.SyntaxNode,
  parentName: string | null,
  lines: string[],
): LLMSymbol | null {
  const assign = node.namedChildren[0];
  if (!assign || assign.type !== 'assignment') return null;
  const left = assign.childForFieldName('left');
  if (!left || left.type !== 'identifier') return null;
  const name = left.text;
  // Only capture UPPER_CASE or __dunder__ constants at module level
  if (parentName !== null && !/^[A-Z_][A-Z0-9_]*$/.test(name) && !/^__\w+__$/.test(name)) return null;
  return {
    name,
    kind: 'constant',
    signature: node.text.split('\n')[0]?.trim().slice(0, 200) ?? name,
    parent: parentName,
    modifiers: [],
    return_type: null,
    parameters: null,
    line: node.startPosition.row + 1,
    end_line: node.endPosition.row + 1,
    col: node.startPosition.column + 1,
    exported: computeExported('python', [], parentName, name),
    comment: getLeadingComment(node, lines),
    tags: [],
  } as LLMSymbol & { end_line: number };
}
