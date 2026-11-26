import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CodeIndexDB } from '../../../store/db.js';
import type { EmbeddingService } from '../../../indexer/search/embeddings.js';
import type { VectorStore } from '../../../store/vectors.js';
import type { CodeCorpus,CodeOptions } from '../../../application/ports/code-corpus.js';
import type { SearchType,HybridSearchResult,DBSymbol } from '../../../shared/types.js';
import type { IndexItem,Neighbor,VectorKind } from '../../../domain/retrieval/types.js';
import { digest,ftsQuery } from '../../../domain/retrieval/text.js';
import { expandGraph } from '../../../indexer/search/graph-expansion-source.js';
import { codeNamespace } from '../../../shared/vector-namespace.js';

function words(value:string):string{return value.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[_/.-]+/g,' ');}
function windows(body:string):string[]{
  if(body.length<=1200)return [body];
  const count=Math.min(4,Math.ceil(body.length/1050));
  return Array.from({length:count},(_,i)=>{const start=Math.round(i*(body.length-1200)/(count-1));return body.slice(start,start+1200);});
}
export class CodeCatalog implements CodeCorpus {
  constructor(private readonly db:CodeIndexDB,private readonly oldEmbedding:EmbeddingService,private readonly oldStore:VectorStore|null){}
  hydrate(id:number,entity:string) {
    const ref=Number(entity.slice(2));return entity.startsWith('f:')?this.db.getFileById(ref,id):this.db.getSymbolById(ref,id);
  }
  graph(id:number,primary:HybridSearchResult[],type:SearchType){return expandGraph(this.db,id,primary,type);}
  lexical(id:number,text:string,type:SearchType,limit:number,options:CodeOptions){
    const found=new Map<string,HybridSearchResult>();
    for(const join of ['AND','OR'] as const){
      const query=ftsQuery(text,join);if(!query)break;
      const add=(item:HybridSearchResult['data'],kind:'symbol'|'file')=>{
        const key=kind+item.id;if(found.has(key))return;
        found.set(key,{data:item,type:kind,id:item.id,score:1/(1+found.size),fts_rank:found.size+1,vector_score:null});
      };
      if(type!=='files')this.db.searchSymbols(id,query,limit).forEach(s=>add(s,'symbol'));
      if(type!=='symbols'){
        this.db.searchFiles(id,query,limit,options).forEach(f=>add(f,'file'));
        this.db.searchFileContents(id,query,limit).forEach(f=>{const file=this.db.getFileById(f.id,id);if(file)add(file,'file');});
      }
      if(found.size>=limit)break;
    }
    return [...found.values()].sort((a,b)=>Number((b.data as DBSymbol).name===text)-Number((a.data as DBSymbol).name===text)).slice(0,limit);
  }
  async items(id:number,root:string):Promise<IndexItem[]> {
    const items:IndexItem[]=[];
    const add=(key:string,entity:string,kind:VectorKind,text:string)=>items.push({key,entity,kind,text,hash:digest(text)});
    for(const f of this.db.listFiles(id)){
      const body=await readFile(join(root,f.path),'utf8');
      const lines=body.split(/\r?\n/);
      const syms=this.db.getSymbolsByFile(id,f.path);
      add('f:'+f.id,'f:'+f.id,'file',[words(f.path),f.summary??'',syms.slice(0,32).map(s=>words(s.name)).join(' '),body.slice(0,550)].join('\n'));
      for(const s of syms){
        const ref='s:'+s.id;
        const label=[s.name,words(s.name),s.kind,s.signature,s.comment,words(f.path)].filter(Boolean).join('\n');
        add(ref,ref,'symbol',label);
        const start=Math.max(0,(s.line??1)-1),end=s.end_line??Math.min(lines.length,start+12);
        const excerpt=lines.slice(start,end).join('\n');
        windows(excerpt).forEach((slice,i)=>{if(slice.trim())add(ref+':body:'+i,ref,'symbol_body',label+'\n'+slice);});
        if(s.parent){
          const peers=syms.filter(p=>p.id!==s.id&&p.parent===s.parent).slice(0,4).map(p=>words(p.name));
          if(peers.length)add(ref+':group',ref,'symbol_group',[label,s.parent,...peers].join('\n'));
        }
      }
    }
    return items;
  }
  async legacy(id:number,name:string,text:string,kinds:VectorKind[],limit:number):Promise<Neighbor[]>{
    const coverage=this.db.getEmbeddingCoverage(id);
    if(!this.oldStore || (!coverage.files_embedded&&!coverage.symbols_embedded))throw Error('No published semantic generation');
    const {vector}=await this.oldEmbedding.embedQuery(text);
    const best=new Map<string,Neighbor>();
    for(const kind of kinds){
      const matches=await this.oldStore.search(vector,{namespace:codeNamespace(name),topK:Math.min(4096,limit*5),filter:{type:kind}});
      for(const m of matches){const entity=(kind==='file'?'f:':'s:')+m.metadata.ref_id;
        if(m.metadata.ref_id && (best.get(entity)?.score??-1)<m.score)best.set(entity,{entity,score:m.score,hash:'',kind});
      }
    }
    return [...best.values()].sort((a,b)=>b.score-a.score).slice(0,limit);
  }
}
