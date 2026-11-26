import type { CodeCorpus,CodeOptions,QueryExpander,SearchDiagnostics } from '../ports/code-corpus.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';
import type { DBFile,DBSymbol,HybridSearchResult } from '../../shared/types.js';
import { planQuery } from '../../indexer/search/planner.js';
import { rrfMerge } from '../../candidate-pipeline/scorers/rrf.js';
import { bounded } from '../../domain/retrieval/text.js';
import type { VectorKind } from '../../domain/retrieval/types.js';
import { languageIdForPath } from '../../shared/utils/language-id.js';
export class SearchCode {
  constructor(private readonly corpus:CodeCorpus,private readonly semantic:SemanticIndex,private readonly expander?:QueryExpander,private readonly graphEnabled=false){}
  async search(id:number,name:string,query:string,options?:CodeOptions){return (await this.searchWithDiag(id,name,query,options)).results;}
  async searchWithDiag(id:number,name:string,query:string,options:CodeOptions={}){
    if(!query.trim()||query.length>4096)throw Error('Enter a query of 1 to 4096 characters');
    const limit=bounded(options.limit,20,100),depth=Math.min(limit*4,400),type=options.type??'all';
    const plan=planQuery(query),mode=options.mode && options.mode!=='auto'?options.mode:plan.mode;
    const diagnostics:SearchDiagnostics={embeddingAvailable:true,vectorAvailable:true,plannerMode:mode,plannerReason:plan.reason};
    const rank=(rows:HybridSearchResult[])=>rows.map(r=>({...r,candidateId:r.type+':'+r.id}));
    const channels:{items:ReturnType<typeof rank>;weight:number}[]=[];
    const lexical=()=>{const rows=this.corpus.lexical(id,query,type,depth,options);diagnostics.ftsCount=rows.length;channels.push({items:rank(rows),weight:1});};
    if(mode!=='vector')lexical();
    const scope=`code:${id}` as const;
    if(mode!=='fts'){
      const kinds:VectorKind[]=type==='files'?['file']:['symbol','symbol_body','symbol_group'];
      if(type==='all')kinds.push('file');
      const variants=[query];
      if(this.expander && plan.mode==='hybrid'){
        try {const extra=await this.expander.expand(query);if(extra && extra!==query)variants.push(extra);}
        catch(e){diagnostics.expansionError=e instanceof Error?e.message:String(e);}
      }
      diagnostics.queryVariants=variants;
      for(const variant of variants){
        try{
          const active=this.semantic.store.active(scope);
          const report=active?await this.semantic.query(scope,variant,kinds,depth):{hits:await this.corpus.legacy(id,name,variant,kinds,depth),error:undefined,generation:undefined};
          if(report.error)throw Error(report.error);
          diagnostics.generation=report.generation;
          const rows:HybridSearchResult[]=[];
          for(const n of report.hits){const data=this.corpus.hydrate(id,n.entity); if(data)rows.push({type:n.entity.startsWith('f:')?'file':'symbol',id:data.id,data,fts_rank:null,vector_score:n.score,score:n.score});}
          diagnostics.vectorRawMatches=(diagnostics.vectorRawMatches??0)+report.hits.length;diagnostics.vectorRehydrated=rows.length;
          channels.push({items:rank(rows),weight:plan.mode==='hybrid'?4:1});
        }catch(e){diagnostics.vectorError=e instanceof Error?e.message:String(e);if(mode==='vector' && !channels.length)lexical();}
      }
    }
    if(this.graphEnabled && mode==='hybrid'){
      const neighbors=this.corpus.graph(id,channels.flatMap(c=>c.items),type);
      diagnostics.graphExpansionCount=neighbors.length;channels.push({items:rank(neighbors),weight:0.4});
    }
    let merged=rrfMerge(channels,{limit:depth}).map(r=>({...r,score:r.rrfScore}));
    const profile=this.semantic.store.profile(scope);
    if(profile.reranker && mode==='hybrid' && merged.length>1){
      try{
        const byId=new Map(merged.map(r=>[r.candidateId,r]));
        const order=await this.semantic.models.rerank(profile,query,merged.map(r=>({id:r.candidateId,text:r.type==='file'?(r.data as DBFile).path:[(r.data as DBSymbol).signature,(r.data as DBSymbol).comment].filter(Boolean).join('\n')})));
        merged=[...new Set([...order,...byId.keys()])].flatMap(k=>byId.has(k)?[byId.get(k)!]:[]);
      }catch(e){diagnostics.rerankError=e instanceof Error?e.message:String(e);}
    }
    if(plan.mode==='hybrid' && mode!=='fts') {
      const seen=new Set<string>();
      const first:typeof merged=[],rest:typeof merged=[];
      for(const hit of merged){const path=hit.type==='file'?(hit.data as DBFile).path:(hit.data as DBSymbol).file_path;
        if(seen.has(path))rest.push(hit);else {seen.add(path);first.push(hit);}}
      merged=[...first,...rest];
    }
    const results=merged.filter(r=>{
      const lang=r.type==='file'?(r.data as DBFile).language:languageIdForPath((r.data as DBSymbol).file_path);
      return (!options.languages?.length||options.languages.includes(lang)) && !options.excludeLanguages?.includes(lang);
    }).slice(0,limit);
    return {results,diagnostics};
  }
}
