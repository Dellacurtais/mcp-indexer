import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  extractSymbolBodyFromContent,
  findSymbolDeclLineFromContent,
} from '../../../domain/code/utils/source-declarations.js';
import type { GrepHit, SkeletonEntry, SymbolBody } from '../../../domain/code/interfaces/source-files.js';

export function readFileSlice(
  absPath: string,
  start: number,
  end: number,
): { lines: string[]; total: number } {
  const content = readFileSync(absPath, 'utf-8');
  const all = content.split('\n');
  const s = Math.max(1, start);
  const e = Math.min(all.length, end);
  return { lines: all.slice(s - 1, e), total: all.length };
}

export function extractSymbolBody(rootPath: string, relPath: string, line: number): SymbolBody {
  const absPath = join(rootPath, relPath);
  const content = readFileSync(absPath, 'utf-8');
  return extractSymbolBodyFromContent(relPath, content, line);
}

export function grepInFiles(
  rootPath: string,
  relPaths: string[],
  pattern: RegExp,
  maxResults: number,
): GrepHit[] {
  const hits: GrepHit[] = [];
  for (const rel of relPaths) {
    if (hits.length >= maxResults) break;
    let content: string;
    try {
      content = readFileSync(join(rootPath, rel), 'utf-8');
    } catch {
      continue;
    }
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (pattern.test(lines[i])) {
        hits.push({ file: rel, line: i + 1, text: lines[i].trim().slice(0, 200) });
        if (hits.length >= maxResults) break;
      }
    }
  }
  return hits;
}

/**
 * Find the first line where a symbol is declared in a file (regex-based fallback).
 * Used when the indexed line is missing/wrong or for symbols not in the DB.
 */
export function findSymbolDeclLine(absPath: string, symbolName: string): number | null {
  let content: string;
  try {
    content = readFileSync(absPath, 'utf-8');
  } catch {
    return null;
  }
  return findSymbolDeclLineFromContent(content, symbolName);
}

/**
 * Locate a symbol across multiple files in the project (regex fallback).
 * Returns first match: { file, line }.
 */
export function locateSymbolInFiles(
  rootPath: string,
  relPaths: string[],
  symbolName: string,
): { file: string; line: number } | null {
  for (const rel of relPaths) {
    const line = findSymbolDeclLine(join(rootPath, rel), symbolName);
    if (line !== null) return { file: rel, line };
  }
  return null;
}

export function extractSkeletonFromFile(absPath: string): SkeletonEntry[] {
  let content: string;
  try {
    content = readFileSync(absPath, 'utf-8');
  } catch {
    return [];
  }
  const lines = content.split('\n');
  const out: SkeletonEntry[] = [];
  const patterns: Array<{ re: RegExp; kind: string }> = [
    { re: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+(\w+)\s*[(<]/, kind: 'function' },
    { re: /^\s*(?:export\s+)?(?:abstract\s+)?class\s+(\w+)\b/, kind: 'class' },
    { re: /^\s*(?:export\s+)?interface\s+(\w+)\b/, kind: 'interface' },
    { re: /^\s*(?:export\s+)?type\s+(\w+)\s*=/, kind: 'type' },
    { re: /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*[=:]/, kind: 'const' },
    {
      re: /^\s*(?:public|private|protected)?\s*(?:static\s+)?(?:async\s+)?(\w+)\s*\([^)]*\)\s*[:{]/,
      kind: 'method',
    },
  ];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const { re, kind } of patterns) {
      const m = line.match(re);
      if (m && m[1] && !['if', 'for', 'while', 'switch', 'catch', 'return'].includes(m[1])) {
        out.push({ line: i + 1, kind, name: m[1], signature: line.trim().slice(0, 200) });
        break;
      }
    }
  }
  return out;
}
export type { GrepHit, SkeletonEntry, SymbolBody } from '../../../domain/code/interfaces/source-files.js';
