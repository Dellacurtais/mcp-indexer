import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { treeSitterSymbols } from '../../code-index/incremental.js';
import { extractSkeletonFromFile } from '../code-reader.js';
/**
 * Tree-sitter-driven skeleton fallback. Used when the symbol DB has no row
 * for the file (project never indexed, or freshly created file). Reads
 * directly from disk under the project root and returns a skeleton-shaped
 * payload that callers can render in either text or JSON form.
 *
 * Returns null when the file isn't on disk or tree-sitter can't parse it.
 */
export async function diskSkeletonFallback(
  projectRoot: string,
  relPath: string,
): Promise<{
  symbols: Array<{
    line: number;
    end_line?: number;
    kind: string;
    name: string;
    signature: string;
    parent: string | null;
  }>;
  lineCount: number;
  bytes: number;
} | null> {
  const abs = join(projectRoot, relPath);
  if (!existsSync(abs)) return null;
  let content: string;
  try {
    content = readFileSync(abs, 'utf-8');
  } catch {
    return null;
  }
  let stat: { size: number };
  try {
    stat = statSync(abs);
  } catch {
    stat = { size: content.length };
  }
  const lineCount = content.split('\n').length;
  const ts = await treeSitterSymbols(relPath, content);
  if (ts) {
    return {
      symbols: ts.symbols.map((s) => ({
        line: s.line,
        end_line: s.end_line,
        kind: s.kind,
        name: s.name,
        signature: s.signature,
        parent: s.parent,
      })),
      lineCount,
      bytes: stat.size,
    };
  }
  // Last-resort regex skeleton — covers languages without a tree-sitter grammar.
  const regex = extractSkeletonFromFile(abs);
  if (regex.length === 0) return null;
  return {
    symbols: regex.map((e) => ({
      line: e.line,
      end_line: undefined,
      kind: e.kind,
      name: e.name,
      signature: e.signature,
      parent: null,
    })),
    lineCount,
    bytes: stat.size,
  };
}
