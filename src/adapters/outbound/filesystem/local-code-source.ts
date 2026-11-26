import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { CodeSource } from '../../../application/ports/interfaces/code-source.js';
import {
  extractSymbolBody,
  grepInFiles,
  locateSymbolInFiles,
  readFileSlice,
  findSymbolDeclLine,
  extractSkeletonFromFile,
} from './code-reader.js';
import { findSymbolOnDisk, findCallersOnDisk } from './utils/disk-symbols.js';
import { diskSkeletonFallback } from './utils/disk-skeleton.js';
import { listDirectoryFromDisk } from './utils/list-code-directory.js';
import { scanDiskForGrep } from './utils/scan-text-files.js';
export class LocalCodeSource implements CodeSource {
  readonly extractSymbolBody = extractSymbolBody;
  readonly grepInFiles = grepInFiles;
  readonly locateSymbolInFiles = locateSymbolInFiles;
  readonly findSymbolOnDisk = findSymbolOnDisk;
  readonly findCallersOnDisk = findCallersOnDisk;
  readonly diskSkeletonFallback = diskSkeletonFallback;
  readonly listDirectoryFromDisk = listDirectoryFromDisk;
  readonly scanDiskForGrep = scanDiskForGrep;

  read(root: string, path: string) {
    return readFileSync(join(root, path), 'utf8');
  }
  fileStat(root: string, path: string) {
    return statSync(join(root, path));
  }
  slice(root: string, path: string, start: number, end: number) {
    return readFileSlice(join(root, path), start, end);
  }
  declaration(root: string, path: string, name: string) {
    return findSymbolDeclLine(join(root, path), name);
  }
  skeleton(root: string, path: string) {
    return extractSkeletonFromFile(join(root, path));
  }
}
