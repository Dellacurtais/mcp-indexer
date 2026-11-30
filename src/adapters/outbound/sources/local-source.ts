import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { SourceReader } from '../../../application/ports/interfaces/documentation.js';
import type { Page, Source } from '../../../domain/documentation/interfaces/model.js';
import { ignored } from './constants/local-source.js';
import { parseDocument } from './document-formats.js';
export class LocalSourceReader implements SourceReader {
  async read(source: Source, signal?: AbortSignal): Promise<Page[]> {
    const files: string[] = [];
    async function visit(path: string, root = false): Promise<void> {
      signal?.throwIfAborted();
      const stat = await lstat(path);
      if (stat.isSymbolicLink()) {
        if (root) throw Error('Select the physical source directory');
        return;
      }
      if (stat.isDirectory()) {
        const entries = await readdir(path, { withFileTypes: true });
        for (const e of entries.sort((a, b) => a.name.localeCompare(b.name)))
          if (!ignored.has(e.name) && !e.isSymbolicLink()) await visit(join(path, e.name));
      } else if (stat.isFile() && /\.(md|markdown|txt|html?|pdf)$/i.test(path)) {
        if (stat.size > 50 * 1024 * 1024) throw Error('Document exceeds 50 MiB: ' + basename(path));
        files.push(path);
      } else if (root) throw Error('Unsupported document format');
    }
    await visit(fileURLToPath(source.uri), true);
    const pages: Page[] = [];
    for (const file of files) {
      signal?.throwIfAborted();
      pages.push(...(await parseDocument(await readFile(file), pathToFileURL(file).href, basename(file))));
    }
    return pages;
  }
}
