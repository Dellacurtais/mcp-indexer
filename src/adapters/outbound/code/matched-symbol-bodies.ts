import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { MatchedSymbolBody } from '../../../application/ports/interfaces/matched-symbol-body.js';
import { digest } from '../../../domain/retrieval/utils/text.js';
import type { CodeIndexDB } from '../sqlite/db.js';
import { symbolLabel, symbolWindows } from './utils/code-catalog.js';

export class MatchedSymbolBodies {
  constructor(private readonly db: CodeIndexDB) {}

  async read(projectId: number, matches: MatchedSymbolBody[]): Promise<Map<number, string>> {
    const bodies = new Map<number, string>();
    const project = this.db.getProject(projectId);
    if (!project || !matches.length) return bodies;
    const root = await realpath(project.root_path).catch(() => undefined);
    if (!root) return bodies;
    const files = new Map<number, MatchedSymbolBody[]>();
    for (const match of matches) {
      if (match.symbol.project_id !== projectId) continue;
      const group = files.get(match.symbol.file_id);
      if (group) group.push(match);
      else files.set(match.symbol.file_id, [match]);
    }
    for (const [fileId, group] of files) {
      const file = this.db.getFileById(fileId, projectId);
      if (!file || file.project_id !== projectId) continue;
      const path = await realpath(resolve(root, file.path)).catch(() => undefined);
      if (!path) continue;
      const local = relative(root, path);
      if (!local || isAbsolute(local) || local === '..' || local.startsWith('..' + sep)) continue;
      const text = await readFile(path, 'utf8').catch(() => undefined);
      if (text === undefined || digest(text) !== file.content_hash) continue;
      const lines = text.split(/\r?\n/);
      for (const { symbol, neighbor } of group) {
        const prefix = 's:' + symbol.id;
        if (neighbor.entity !== prefix + '@' + file.content_hash || neighbor.kind !== 'symbol_body') continue;
        const slices = symbolWindows(symbol, lines);
        const index = slices.findIndex((_, i) => neighbor.itemKey === prefix + ':body:' + i);
        if (index < 0) continue;
        const body = slices[index];
        if (digest(symbolLabel(symbol, file, text) + '\n' + body) === neighbor.hash)
          bodies.set(symbol.id, body);
      }
    }
    return bodies;
  }
}
