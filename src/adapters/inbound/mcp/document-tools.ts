import type { QueryCollection } from '../../../application/documentation/query-collection.js';
import type { DocScope } from '../../../domain/documentation/model.js';
import type { SearchMode } from '../../../domain/retrieval/types.js';
import type { McpTool } from '../../../mcp/tool.js';
const str={type:'string'},num={type:'integer'};
const definition=(name:string,description:string,properties:Record<string,unknown>,required:string[]=[])=>({
  name,description,inputSchema:{type:'object' as const,properties,required,additionalProperties:false}
});
export const docDefinitions=[
  definition('rag_search_docs','Search documentation in the current scope. Hits carry stable passage IDs, section headings, source citations and snippets.',{query:str,collection:str,limit:num,mode:{enum:['fts','vector','hybrid','auto'],type:'string'}},['query']),
  definition('rag_read_doc','Read a cited passage by ID. Use next_offset for pagination and neighbors for surrounding text.',{chunk_id:str,offset:num,limit:num,neighbors:num},['chunk_id']),
  definition('rag_doc_outline','Browse accessible collections, sources in a collection, or headings in a source.',{collection:str,source_id:num,offset:num,limit:num}),
];
export async function callDocumentTool(query:QueryCollection,scope:DocScope,name:string,args:Record<string,unknown>){
  const collection=typeof args.collection==='string'?args.collection:undefined;
  if(name==='rag_search_docs')return query.search(scope,String(args.query??''),{collection,mode:args.mode as SearchMode,limit:args.limit as number});
  if(name==='rag_read_doc')return query.read(scope,String(args.chunk_id??''),args.offset as number,args.limit as number,args.neighbors as number);
  if(name==='rag_doc_outline')return query.outline(scope,{collection,source_id:args.source_id as number,offset:args.offset as number,limit:args.limit as number});
  throw Error('Unknown documentation tool');
}
export const docTools:McpTool[]=docDefinitions.map(def=>({...def,uncapped:true,handler:async(args,ctx)=>
  JSON.stringify(await callDocumentTool(ctx.runtime.rag.query,{projectId:ctx.projectId},def.name,args))}));
