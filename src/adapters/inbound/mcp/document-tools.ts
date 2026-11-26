import type { QueryCollection } from '../../../application/documentation/query-collection.js';
import type { DocScope } from '../../../domain/documentation/interfaces/model.js';
import type { SearchMode } from '../../../domain/retrieval/profiles.js';
import { docDefinitions } from './constants/document-tools.js';
import type { McpTool } from './tool.js';
export { docDefinitions } from './constants/document-tools.js';
export async function callDocumentTool(
  query: QueryCollection,
  scope: DocScope,
  name: string,
  args: Record<string, unknown>,
) {
  const collection = typeof args.collection === 'string' ? args.collection : undefined;
  if (name === 'rag_search_docs')
    return query.search(scope, String(args.query ?? ''), {
      collection,
      mode: args.mode as SearchMode,
      limit: args.limit as number,
    });
  if (name === 'rag_read_doc')
    return query.read(
      scope,
      String(args.chunk_id ?? ''),
      args.offset as number,
      args.limit as number,
      args.neighbors as number,
    );
  if (name === 'rag_doc_outline')
    return query.outline(scope, {
      collection,
      source_id: args.source_id as number,
      offset: args.offset as number,
      limit: args.limit as number,
    });
  throw Error('Unknown documentation tool');
}
export const docTools: McpTool[] = docDefinitions.map((def) => ({
  ...def,
  uncapped: true,
  handler: async (args, ctx) =>
    JSON.stringify(
      await callDocumentTool(ctx.runtime.rag.query, { projectId: ctx.projectId }, def.name, args),
    ),
}));
