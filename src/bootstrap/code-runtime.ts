import type { CodeIndexDB } from '../store/db.js';
import type { ProviderStore } from '../store/provider-store.js';
import { createEmbeddingService } from '../indexer/search/embeddings.js';
import { createVectorStore } from '../store/vectors.js';
import { CodeCatalog } from '../adapters/outbound/code/code-catalog.js';
import { HypotheticalCode } from '../adapters/outbound/models/query-expander.js';
import { SearchCode } from '../application/code/search-code.js';
import { RagRuntime } from './rag.js';
import { runStructuralIndex } from '../indexer/indexer/structural.js';
import { stat } from 'node:fs/promises';

export class CodeRuntime {
  readonly rag:RagRuntime;
  readonly search:SearchCode;
  private readonly catalog:CodeCatalog;
  constructor(private readonly db:CodeIndexDB,providers:ProviderStore){
    this.rag=new RagRuntime(db);
    this.catalog=new CodeCatalog(db,createEmbeddingService(providers),createVectorStore(providers));
    const expander=process.env.RAG_HYDE_ENDPOINT && process.env.RAG_HYDE_MODEL
      ?new HypotheticalCode(process.env.RAG_HYDE_ENDPOINT,process.env.RAG_HYDE_MODEL):undefined;
    this.search=new SearchCode(this.catalog,this.rag.semantic,expander,process.env.MCP_PIPELINES_GRAPH_EXPANSION==='1');
  }
  async index(id:number,root:string,embeddings:boolean,progress?:(done:number,total:number)=>void){
    if(!(await stat(root)).isDirectory())throw Error('Code root is unavailable');
    const result=await runStructuralIndex(this.db,id,{});
    if(result.errorCount)throw Error('Structural indexing encountered '+result.errorCount+' errors');
    if(!embeddings)return {files:result.totalFiles,semantic:null};
    const items=await this.catalog.items(id,root);
    const semantic=await this.rag.semantic.rebuild(`code:${id}`,items,undefined,progress);
    return {files:result.totalFiles,semantic};
  }
}
