import { stat } from 'node:fs/promises';
import type { StructureIndex } from '../../../application/ports/interfaces/structure-index.js';
import type { CodeIndexDB } from '../sqlite/db.js';
import { runStructuralIndex } from './structural.js';

export class StructuralIndexer implements StructureIndex {
  constructor(private readonly db: CodeIndexDB) {}
  async refresh(id: number, root: string): Promise<number> {
    if (!(await stat(root)).isDirectory()) throw Error('Code root is unavailable');
    const result = await runStructuralIndex(this.db, id, { allowEmptyWipe: true });
    if (result.aborted || result.errorCount)
      throw Error('Structural indexing incomplete: ' + (result.aborted || result.errorCount + ' errors'));
    return result.totalFiles;
  }
}
