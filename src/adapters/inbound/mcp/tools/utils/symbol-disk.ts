import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { treeSitterSymbols } from '../../../../outbound/code-index/incremental.js';
import {
  extractSymbolBody,
  grepInFiles,
  locateSymbolInFiles,
} from '../../../../outbound/filesystem/code-reader.js';
import { scanDiskForGrep } from '../search.js';

/**
 * Disk-only fallback that locates a symbol's defining file/line/body without
 * touching the symbol DB. Used by find_references / prepare_edit / trace_usage
 * when the project is not indexed (or the symbol is too new for the DB).
 *
 * Returns null when no candidate file matches.
 */
export async function findSymbolOnDisk(
  projectRoot: string,
  symbolName: string,
  hintPath?: string,
): Promise<{
  file: string;
  line: number;
  body: { start_line: number; end_line: number; body: string } | null;
  fileSymbols: Array<{ name: string; kind: string; line: number; signature: string }>;
} | null> {
  const candidateFiles = hintPath
    ? [hintPath]
    : await scanDiskForGrep(
        projectRoot,
        '**/*.{ts,tsx,js,jsx,mjs,cjs,py,go,rs,java,cs,kt,swift,rb,php,c,h,cpp,hpp}',
      );
  const located = locateSymbolInFiles(projectRoot, candidateFiles, symbolName);
  if (!located) return null;
  const abs = join(projectRoot, located.file);
  let content: string;
  try {
    content = readFileSync(abs, 'utf-8');
  } catch {
    return null;
  }
  let body: { start_line: number; end_line: number; body: string } | null = null;
  try {
    const b = extractSymbolBody(projectRoot, located.file, located.line);
    body = { start_line: b.start_line, end_line: b.end_line, body: b.body };
  } catch {
    /* ignore */
  }
  const ts = await treeSitterSymbols(located.file, content);
  const fileSymbols = (ts?.symbols ?? []).map((s) => ({
    name: s.name,
    kind: s.kind,
    line: s.line,
    signature: s.signature,
  }));
  return { file: located.file, line: located.line, body, fileSymbols };
}

/**
 * Disk-only caller search. Greps the project tree for `\bname\b` and reports
 * raw text hits. The `excludeFile` and `excludeLine` args drop the symbol's
 * own definition line so it doesn't masquerade as a caller.
 */
export async function findCallersOnDisk(
  projectRoot: string,
  symbolName: string,
  excludeFile: string | null,
  excludeLine: number | null,
  max: number,
): Promise<Array<{ file: string; line: number; text: string }>> {
  const files = await scanDiskForGrep(
    projectRoot,
    '**/*.{ts,tsx,js,jsx,mjs,cjs,py,go,rs,java,cs,kt,swift,rb,php,c,h,cpp,hpp}',
  );
  const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`);
  const hits = grepInFiles(projectRoot, files, re, max + 5);
  return hits.filter((h) => !(h.file === excludeFile && h.line === excludeLine)).slice(0, max);
}
