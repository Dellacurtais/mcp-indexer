import Parser from 'web-tree-sitter';
import type { LLMReference, SymbolKind } from '../../../../../domain/code/interfaces/index.js';
import { IMPORT_NODES } from './language-nodes.js';

// ─── Import / Dependency extraction ─────────────────────────

export function extractImportsAndRefs(
  rootNode: Parser.SyntaxNode,
  language: string,
  content: string,
  filePath: string,
): {
  internalDeps: string[];
  externalDeps: string[];
  allDeps: string[];
  references: LLMReference[];
} {
  const importNodeTypes = IMPORT_NODES[language] ?? [];
  const internalDeps: string[] = [];
  const externalDeps: string[] = [];
  const allDeps: string[] = [];
  const references: LLMReference[] = [];
  const seen = new Set<string>();

  const walk = (node: Parser.SyntaxNode) => {
    if (importNodeTypes.includes(node.type)) {
      const importInfo = parseImportNode(node, language);
      if (importInfo && !seen.has(importInfo.modulePath)) {
        seen.add(importInfo.modulePath);
        allDeps.push(importInfo.modulePath);

        if (importInfo.isInternal) {
          internalDeps.push(importInfo.modulePath);
        } else {
          externalDeps.push(importInfo.modulePath);
        }

        // Build references for named imports
        for (const name of importInfo.importedNames) {
          references.push({
            symbol_name: name,
            kind: 'other' as SymbolKind,
            line: node.startPosition.row + 1,
            col: node.startPosition.column + 1,
            snippet: node.text.split('\n')[0]?.trim().slice(0, 120),
          });
        }
      }
    }

    for (const child of node.namedChildren) {
      walk(child);
    }
  };

  walk(rootNode);
  return { internalDeps, externalDeps, allDeps, references };
}

/** Parse an import/require node to extract module path and imported names. */
export function parseImportNode(
  node: Parser.SyntaxNode,
  language: string,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  if (['typescript', 'tsx', 'javascript'].includes(language)) {
    return parseTsImport(node);
  }
  if (language === 'python') {
    return parsePyImport(node);
  }
  if (language === 'go') {
    return parseGoImport(node);
  }
  if (language === 'java' || language === 'kotlin') {
    return parseJavaImport(node);
  }
  if (language === 'rust') {
    return parseRustImport(node);
  }
  if (language === 'csharp') {
    return parseCsharpImport(node);
  }
  if (language === 'cpp' || language === 'c') {
    return parseCppImport(node);
  }
  if (language === 'php') {
    return parsePhpImport(node);
  }
  if (language === 'ruby') {
    return parseRubyImport(node);
  }
  if (language === 'swift') {
    return parseSwiftImport(node);
  }
  return null;
}

export function parseTsImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  // Find string literal with the module path
  const source =
    node.childForFieldName('source') ??
    node.namedChildren.find((c) => c.type === 'string' || c.type === 'string_literal');
  if (!source) return null;

  const modulePath = source.text.replace(/['"]/g, '');
  const isInternal = modulePath.startsWith('.') || modulePath.startsWith('/');

  const importedNames: string[] = [];

  // Named imports: import { foo, bar } from '...'
  for (const child of node.descendantsOfType('import_specifier')) {
    const name = child.childForFieldName('name')?.text ?? child.text;
    importedNames.push(name);
  }

  // Default import: import Foo from '...'
  const defaultImport = node.namedChildren.find((c) => c.type === 'identifier');
  if (defaultImport && !importedNames.includes(defaultImport.text)) {
    importedNames.push(defaultImport.text);
  }

  // Namespace import: import * as ns from '...'
  const nsImport = node.namedChildren.find((c) => c.type === 'namespace_import');
  if (nsImport) {
    const alias = nsImport.childForFieldName('name')?.text ?? nsImport.text.replace(/^\*\s*as\s+/, '');
    importedNames.push(alias);
  }

  return { modulePath, isInternal, importedNames };
}

export function parsePyImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  if (node.type === 'import_statement') {
    const nameNode = node.namedChildren.find((c) => c.type === 'dotted_name' || c.type === 'aliased_import');
    if (!nameNode) return null;
    const modulePath =
      nameNode.type === 'aliased_import' ? (nameNode.namedChildren[0]?.text ?? nameNode.text) : nameNode.text;
    return {
      modulePath,
      isInternal: modulePath.startsWith('.'),
      importedNames: [modulePath.split('.').pop() ?? modulePath],
    };
  }

  if (node.type === 'import_from_statement') {
    const moduleNode =
      node.childForFieldName('module_name') ??
      node.namedChildren.find((c) => c.type === 'dotted_name' || c.type === 'relative_import');
    const modulePath = moduleNode?.text ?? '';
    const importedNames: string[] = [];
    for (const child of node.namedChildren) {
      if (child.type === 'dotted_name' && child !== moduleNode) {
        importedNames.push(child.text);
      }
      if (child.type === 'aliased_import') {
        importedNames.push(child.namedChildren[0]?.text ?? child.text);
      }
    }
    return { modulePath, isInternal: modulePath.startsWith('.'), importedNames };
  }

  return null;
}

export function parseGoImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const specs = node.descendantsOfType('import_spec');
  if (specs.length === 0) {
    // Single import: import "fmt"
    const pathNode = node.namedChildren.find((c) => c.type === 'interpreted_string_literal');
    if (!pathNode) return null;
    const modulePath = pathNode.text.replace(/"/g, '');
    const pkgName = modulePath.split('/').pop() ?? modulePath;
    return { modulePath, isInternal: !modulePath.includes('.'), importedNames: [pkgName] };
  }

  // Grouped imports — take first for simplicity (indexer calls per-file)
  const first = specs[0];
  const pathNode = first.namedChildren.find((c) => c.type === 'interpreted_string_literal');
  if (!pathNode) return null;
  const modulePath = pathNode.text.replace(/"/g, '');
  const pkgName = modulePath.split('/').pop() ?? modulePath;
  return { modulePath, isInternal: !modulePath.includes('.'), importedNames: [pkgName] };
}

export function parseJavaImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  // import com.example.Foo;
  const text = node.text
    .replace(/^import\s+(static\s+)?/, '')
    .replace(/;\s*$/, '')
    .trim();
  const parts = text.split('.');
  const name = parts.pop() ?? text;
  return { modulePath: text, isInternal: false, importedNames: name === '*' ? [] : [name] };
}

export function parseRustImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const text = node.text
    .replace(/^(use|extern\s+crate)\s+/, '')
    .replace(/;\s*$/, '')
    .trim();
  const modulePath = text.split('::').slice(0, -1).join('::') || text;
  const lastPart = text.split('::').pop() ?? text;
  const isInternal = text.startsWith('crate::') || text.startsWith('self::') || text.startsWith('super::');
  return { modulePath, isInternal, importedNames: [lastPart.replace(/[{}]/g, '')] };
}

export function parseCsharpImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const text = node.text
    .replace(/^using\s+(static\s+)?/, '')
    .replace(/;\s*$/, '')
    .trim();
  const parts = text.split('.');
  const name = parts.pop() ?? text;
  return { modulePath: text, isInternal: false, importedNames: [name] };
}

export function parseCppImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const pathNode = node.childForFieldName('path');
  if (!pathNode) return null;
  const modulePath = pathNode.text.replace(/[<>"]/g, '');
  const isInternal = pathNode.text.startsWith('"');
  return { modulePath, isInternal, importedNames: [] };
}

export function parsePhpImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const text = node.text
    .replace(/^use\s+/, '')
    .replace(/;\s*$/, '')
    .trim();
  const parts = text.split('\\');
  const name = parts.pop() ?? text;
  return { modulePath: text, isInternal: false, importedNames: [name] };
}

export function parseRubyImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  // Ruby: require 'foo' or require_relative 'bar'
  if (node.type !== 'call') return null;
  const method = node.childForFieldName('method')?.text;
  if (method !== 'require' && method !== 'require_relative') return null;
  const args = node.childForFieldName('arguments');
  const strNode = args?.namedChildren.find((c) => c.type === 'string' || c.type === 'string_literal');
  if (!strNode) return null;
  const modulePath = strNode.text.replace(/['"]/g, '');
  return { modulePath, isInternal: method === 'require_relative', importedNames: [] };
}

export function parseSwiftImport(
  node: Parser.SyntaxNode,
): { modulePath: string; isInternal: boolean; importedNames: string[] } | null {
  const text = node.text.replace(/^import\s+/, '').trim();
  return { modulePath: text, isInternal: false, importedNames: [text] };
}
