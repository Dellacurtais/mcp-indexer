import { definition } from '../utils/tool-definition.js';

export const str = { type: 'string' },
  num = { type: 'integer' };

export const docDefinitions = [
  definition(
    'rag_search_docs',
    'Search documentation in the current scope. Hits carry stable passage IDs, section headings, source citations and snippets.',
    {
      query: str,
      collection: str,
      limit: num,
      mode: { enum: ['fts', 'vector', 'hybrid', 'auto'], type: 'string' },
    },
    ['query'],
  ),
  definition(
    'rag_read_doc',
    'Read a cited passage by ID. Use next_offset for pagination and neighbors for surrounding text.',
    { chunk_id: str, offset: num, limit: num, neighbors: num },
    ['chunk_id'],
  ),
  definition(
    'rag_doc_outline',
    'Browse accessible collections, sources in a collection, or headings in a source.',
    { collection: str, source_id: num, offset: num, limit: num },
  ),
];
