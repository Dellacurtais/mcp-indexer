import type { SymbolBody, GrepHit, SkeletonEntry } from '../../../domain/code/interfaces/source-files.js';
export interface CodeSource {
  extractSymbolBody(rootPath: string, relPath: string, line: number): SymbolBody;
  grepInFiles(rootPath: string, relPaths: string[], pattern: RegExp, maxResults: number): GrepHit[];
  locateSymbolInFiles(
    rootPath: string,
    relPaths: string[],
    symbolName: string,
  ): { file: string; line: number } | null;
  findSymbolOnDisk(
    projectRoot: string,
    symbolName: string,
    hintPath?: string,
  ): Promise<{
    file: string;
    line: number;
    body: { start_line: number; end_line: number; body: string } | null;
    fileSymbols: Array<{ name: string; kind: string; line: number; signature: string }>;
  } | null>;
  findCallersOnDisk(
    projectRoot: string,
    symbolName: string,
    excludeFile: string | null,
    excludeLine: number | null,
    max: number,
  ): Promise<Array<{ file: string; line: number; text: string }>>;
  diskSkeletonFallback(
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
  } | null>;
  listDirectoryFromDisk(rootPath: string, prefix: string, depth: number): string[];
  scanDiskForGrep(rootPath: string, glob: string | undefined): Promise<string[]>;
  read(root: string, path: string): string;
  fileStat(root: string, path: string): { size: number; isFile(): boolean };
  slice(root: string, path: string, start: number, end: number): { lines: string[]; total: number };
  declaration(root: string, path: string, name: string): number | null;
  skeleton(root: string, path: string): SkeletonEntry[];
}
