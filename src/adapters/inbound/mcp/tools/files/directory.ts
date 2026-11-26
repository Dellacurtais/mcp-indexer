import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineTool } from '../../tool.js';
import { withProject } from '../utils/project-tool.js';

export const list_directory = defineTool({
  name: 'list_directory',
  description:
    'List files under a path prefix. Reads from the index when populated; falls back to a bounded disk scan when the index has nothing for the path (project not indexed, or directory created in this session).',
  inputSchema: {
    type: 'object',
    properties: { project_name: { type: 'string' }, path: { type: 'string' }, depth: { type: 'number' } },
    required: ['project_name'],
  },
  handler: withProject((args, { db }, project) => {
    const prefix = (args.path as string | undefined) ?? '';
    const depth = (args.depth as number) ?? 2;
    const files = db.listFiles(project.id);
    const baseDepth = prefix ? prefix.split('/').filter(Boolean).length : 0;
    const filtered = files.filter((f) => !prefix || f.path.startsWith(prefix));
    const out: string[] = [];
    for (const f of filtered) {
      const parts = f.path.split('/');
      if (parts.length - baseDepth > depth + 1) continue;
      out.push(`${f.path} (${f.line_count}L)`);
    }
    if (out.length > 0) {
      return out.slice(0, 200).join('\n');
    }
    // Disk fallback: index is empty for this prefix. Walk the directory
    // directly so the agent gets useful results in non-indexed projects
    // and on freshly created paths.
    const diskEntries = listDirectoryFromDisk(project.root_path, prefix, depth);
    if (diskEntries.length === 0) {
      return 'Empty.';
    }
    return `[disk fallback — index has no entries for this path]\n` + diskEntries.slice(0, 200).join('\n');
  }),
});

/**
 * Bounded recursive directory listing for the disk fallback. Skips the same
 * standard ignore dirs the project scanner uses so we don't dump
 * `node_modules` into the result. Lines mirror the indexed format
 * (`<rel-path> (<size>B)`) so the LLM doesn't need to special-case the
 * fallback output.
 */
export function listDirectoryFromDisk(rootPath: string, prefix: string, depth: number): string[] {
  const IGNORE = new Set([
    'node_modules',
    '.git',
    'dist',
    'build',
    'out',
    '.next',
    '.mcp-indexer',
    '.cache',
    '.turbo',
    'coverage',
  ]);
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
      if (IGNORE.has(entry.name)) continue;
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
