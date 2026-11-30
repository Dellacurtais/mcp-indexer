import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { IGNORED_DIRECTORIES } from '../constants/directory.js';
/**
 * Bounded recursive directory listing for the disk fallback. Skips the same
 * standard ignore dirs the project scanner uses so we don't dump
 * `node_modules` into the result. Lines mirror the indexed format
 * (`<rel-path> (<size>B)`) so the LLM doesn't need to special-case the
 * fallback output.
 */
export function listDirectoryFromDisk(rootPath: string, prefix: string, depth: number): string[] {
  const startAbs = prefix ? join(rootPath, prefix) : rootPath;
  let stat: { isDirectory(): boolean };
  try {
    stat = statSync(startAbs);
  } catch {
    return [];
  }
  if (!stat.isDirectory()) {
    // The prefix points at a file: report just that one.
    try {
      const fileStat = statSync(startAbs);
      const norm = prefix.replace(/\\/g, '/');
      return [`${norm} (${fileStat.size}B)`];
    } catch {
      return [];
    }
  }
  const out: string[] = [];
  const walk = (absDir: string, relDir: string, level: number): void => {
    if (level > depth) return;
    let entries: { name: string; isDirectory(): boolean; isFile(): boolean }[] = [];
    try {
      entries = readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (out.length >= 500) return;
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
      const childRel = relDir ? `${relDir}/${entry.name}` : entry.name;
      const childAbs = join(absDir, entry.name);
      if (entry.isDirectory()) {
        out.push(`${childRel}/`);
        walk(childAbs, childRel, level + 1);
      } else if (entry.isFile()) {
        let size = 0;
        try {
          size = statSync(childAbs).size;
        } catch {
          /* ignore */
        }
        out.push(`${childRel} (${size}B)`);
      }
    }
  };
  walk(startAbs, prefix, 0);
  return out;
}
