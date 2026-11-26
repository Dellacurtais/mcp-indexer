import type { DocumentRepository, SourceReader } from '../ports/documentation.js';
import type { SemanticIndex } from '../retrieval/semantic-index.js';
import type { Collection } from '../../domain/documentation/model.js';
import { SectionChunker } from '../../domain/documentation/section-chunker.js';
import { digest } from '../../domain/retrieval/text.js';

export class IndexCollection {
  constructor(private readonly db:DocumentRepository, private readonly local:SourceReader,private readonly web:SourceReader,private readonly semantic:SemanticIndex) {}
  async execute(collection:Collection, embeddings=true, signal?:AbortSignal) {
    const errors:string[]=[];
    for(const source of this.db.sources(collection.id)){
      signal?.throwIfAborted();
      const ticket=this.db.sourceStart(source.id);
      try {
        const pages=await (source.kind==='web'?this.web:this.local).read(source,signal);
        const empty=pages.filter(p=>!p.markdown.trim()).length;
        const passages=new SectionChunker().split(source,pages);
        signal?.throwIfAborted();
        this.db.reconcile(source,ticket,passages);
        if(empty)this.db.failed(source.id,ticket,empty+' page(s) have no extractable text');
      } catch(error) {
        const reason=error instanceof Error?error.message:String(error);
        this.db.failed(source.id,ticket,reason); errors.push(source.uri+' — '+reason);
        signal?.throwIfAborted();
      }
    }
    const passages=this.db.passages(collection.id);
    let generation:number|undefined,embedded=0;
    if(embeddings) {
      const items=passages.map(p=>{
        const text=[p.title,p.heading,p.content].join('\n');
        return {key:p.id,entity:p.id,kind:'passage' as const,text,hash:digest(text)};
      });
      try {const r=await this.semantic.rebuild(`docs:${collection.id}`,items,signal);generation=r.id;embedded=r.embedded;}
      catch(error){signal?.throwIfAborted();errors.push('Semantics: '+(error instanceof Error?error.message:String(error)));}
    }
    return {collection:collection.name,passages:passages.length,generation,embedded,errors};
  }
}
