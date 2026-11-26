import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bounded } from '../../domain/retrieval/utils/text.js';
import type { DocumentRepository } from '../ports/interfaces/documentation.js';
export class RegisterSource {
  constructor(private readonly documents: DocumentRepository) {}
  add(name: string, input: string, depth = 2, pages = 100) {
    if (!input?.trim()) throw Error('Source is required');
    const web = /^https?:\/\//i.test(input);
    const uri = web ? new URL(input) : pathToFileURL(resolve(input));
    if (uri.username || uri.password) throw Error('Source must use a public URL without credentials');
    uri.hash = '';
    return this.documents.add(
      name.trim(),
      web ? 'web' : 'local',
      uri.href,
      bounded(depth, 2, 8, 0),
      bounded(pages, 100, 1000),
    );
  }
}
