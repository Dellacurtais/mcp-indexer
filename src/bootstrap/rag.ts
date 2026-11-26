import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CodeIndexDB } from '../store/db.js';
import { SqliteDocumentRepository } from '../adapters/outbound/sqlite/document-repository.js';
import { SqliteGenerationStore } from '../adapters/outbound/sqlite/generation-store.js';
import { ProfileModels } from '../adapters/outbound/models/profile-models.js';
import { LocalSourceReader } from '../adapters/outbound/sources/local-source.js';
import { WebSourceReader } from '../adapters/outbound/sources/web-source.js';
import { IndexCollection } from '../application/documentation/index-collection.js';
import { QueryCollection } from '../application/documentation/query-collection.js';
import { SemanticIndex } from '../application/retrieval/semantic-index.js';
import { bounded } from '../domain/retrieval/text.js';
import { e5Profile,graniteProfile,type SemanticProfile, type Scope } from '../domain/retrieval/types.js';

export class RagRuntime {
  readonly documents:SqliteDocumentRepository;
  readonly semantic:SemanticIndex;
  readonly ingest:IndexCollection;
  readonly query:QueryCollection;
  constructor(db:CodeIndexDB){
    this.documents=new SqliteDocumentRepository(db.raw());
    this.semantic=new SemanticIndex(new SqliteGenerationStore(db.raw()),new ProfileModels());
    this.ingest=new IndexCollection(this.documents,new LocalSourceReader(),new WebSourceReader(),this.semantic);
    this.query=new QueryCollection(this.documents,this.semantic);
  }
  add(name:string,input:string,depth=2,pages=100){
    if(!input?.trim())throw Error('Source is required');
    const web=/^https?:\/\//i.test(input);
    const uri=web?new URL(input):pathToFileURL(resolve(input));
    if(uri.username||uri.password)throw Error('Source must use a public URL without credentials');
    uri.hash='';
    return this.documents.add(name.trim(),web?'web':'local',uri.href,bounded(depth,2,8,0),bounded(pages,100,1000));
  }
  configure(scope:Scope,mode:string,opts:Record<string,unknown>) {
    const endpoint=(value:unknown)=>{
      const url=new URL(String(value));if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)throw Error('Use a model endpoint without embedded credentials or query parameters');
      return url.href;
    };
    let profile:SemanticProfile;
    if(mode==='e5'||mode==='granite')profile={...(mode==='e5'?e5Profile:graniteProfile)};
    else if(mode==='remote'){
      if(!opts.model||!opts.revision||!opts.dimensions||!opts.endpoint)throw Error('Remote profiles require model, revision, dimensions and endpoint');
      profile={provider:'remote',model:String(opts.model),revision:String(opts.revision),dimensions:bounded(opts.dimensions,384,8192),protocol:opts.protocol==='e5'?'e5':'plain',endpoint:endpoint(opts.endpoint)};
    } else throw Error('Select e5, granite or remote');
    if(opts.keyEnv){if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(String(opts.keyEnv)))throw Error('Invalid credential variable');profile.keyEnv=String(opts.keyEnv);}
    if(opts.reranker)profile.reranker=String(opts.reranker);
    if(opts.rerankEndpoint)profile.rerankEndpoint=endpoint(opts.rerankEndpoint);
    this.semantic.store.configure(scope,profile);return profile;
  }
}
