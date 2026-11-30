import ignore from 'ignore';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BINARY_EXTENSIONS, DEFAULT_IGNORE_PATTERNS } from './constants/scanner-ignore.js';
import type { ScannerIgnore } from './interfaces/scanner-ignore.js';
export { GLOB_PRUNE_DIRS } from './constants/scanner-ignore.js';
export type { ScannerIgnore } from './interfaces/scanner-ignore.js';

function getExtension(filePath: string): string {
  const lastDot = filePath.lastIndexOf('.');
  if (lastDot === -1) return '';
  return filePath.slice(lastDot).toLowerCase();
}

/**
 * Build the composite ignore filter for a project root: defaults + caller
 * patterns + .gitignore + .mcpindexignore (project-specific rules).
 */
export function buildScannerIgnore(
  rootPath: string,
  extraPatterns: string[],
  isHardExcluded: (relPath: string) => boolean,
): ScannerIgnore {
  const ig = ignore();
  ig.add(DEFAULT_IGNORE_PATTERNS);
  ig.add(extraPatterns);

  const gitignorePath = join(rootPath, '.gitignore');
  if (existsSync(gitignorePath)) {
    ig.add(readFileSync(gitignorePath, 'utf-8'));
  }

  const mcpIgnorePath = join(rootPath, '.mcpindexignore');
  if (existsSync(mcpIgnorePath)) {
    ig.add(readFileSync(mcpIgnorePath, 'utf-8'));
  }

  return {
    ignores(relPath: string): boolean {
      if (BINARY_EXTENSIONS.has(getExtension(relPath))) return true;
      if (ig.ignores(relPath)) return true;
      if (isHardExcluded(relPath)) return true;
      return false;
    },
  };
}
