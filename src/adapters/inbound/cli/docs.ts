import {Command} from 'commander';
import { openDb,resolveRoot } from '../../../cli/commands/shared.js';
import { RagRuntime } from '../../../bootstrap/rag.js';
import { disposeModels } from '../../outbound/models/profile-models.js';
import type { CodeIndexDB } from '../../../store/db.js';
import {basename} from 'node:path';

export async function withRag<T>(operation:(app:RagRuntime,db:CodeIndexDB)=>T|Promise<T>){
  const {db}=openDb();
  try{return await operation(new RagRuntime(db),db);}finally{db.close();}
}
async function report(operation:Parameters<typeof withRag>[0]){
  try{const value=await withRag(operation);console.log(JSON.stringify(value,null,2));
    if(value && typeof value==='object' && 'errors' in value && Array.isArray(value.errors) && value.errors.length)process.exitCode=1;
  }finally{await disposeModels();}
}
export function projectFor(db:CodeIndexDB,input:string){
  const root=resolveRoot(input);
  return db.getProjectByPath(root)??db.createProject(basename(root),root);
}
function profileOptions(command:Command){return command.option('--model <id>').option('--revision <id>').option('--dimensions <n>').option('--protocol <kind>').option('--endpoint <url>').option('--key-env <name>').option('--reranker <id>').option('--rerank-endpoint <url>');}
export function registerDocs(program:Command){
  const docs=program.command('docs').description('Manage and search documentation collections');
  docs.command('list').action(()=>report(r=>r.documents.collections()));
  docs.command('add <collection> <source>').option('--depth <n>','site link depth','2').option('--pages <n>','maximum pages','100').action((c,s,o)=>report(r=>r.add(c,s,+o.depth,+o.pages)));
  for(const cmd of ['link','unlink']){
    docs.command(cmd+' <collection> <project>').action((name,path)=>report((r,db)=>{const c=r.documents.require(name);const p=projectFor(db,path);r.documents.link(c.id,p.id,cmd==='link');return {collection:name,project:p.name,linked:cmd==='link'};}));
  }
  docs.command('index <collection>').option('--no-embeddings').action((c,o)=>report(r=>r.ingest.execute(r.documents.require(c),o.embeddings)));
  docs.command('status <collection>').action(c=>report(r=>{const col=r.documents.require(c);return {collection:c,sources:r.documents.sources(col.id),passages:r.documents.passages(col.id).length,generation:r.semantic.store.active(`docs:${col.id}`),profile:r.semantic.store.profile(`docs:${col.id}`)};}));
  docs.command('search <collection> <query>').option('--mode <mode>','retrieval mode','hybrid').option('--limit <n>','maximum hits','5').action((c,q,o)=>report(r=>r.query.search({collection:c},q,{mode:o.mode,limit:+o.limit})));
  profileOptions(docs.command('profile <collection> <profile>')).action((c,p,o)=>report(r=>r.configure(`docs:${r.documents.require(c).id}`,p,o)));
  profileOptions(program.command('profile <project> <profile>')).action((root,p,o)=>report((r,db)=>r.configure(`code:${projectFor(db,root).id}`,p,o)));
}
