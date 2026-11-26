import { createRequire } from 'node:module';
const robotsParser = createRequire(import.meta.url)('robots-parser') as (uri:string, body:string)=>{isAllowed(url:string,agent:string):boolean|undefined};
import type { Page, Source } from '../../../domain/documentation/model.js';
import type { SourceReader } from '../../../application/ports/documentation.js';
import { htmlDocument,parseDocument } from './document-formats.js';
const agent='CodeContextIndexer';
const bytesLimit=20*1024*1024;
async function fetchPage(url:URL,signal?:AbortSignal) {
  const timeout=AbortSignal.timeout(20000);
  return fetch(url,{redirect:'manual',headers:{'user-agent':agent},signal:signal?AbortSignal.any([signal,timeout]):timeout});
}
async function limited(response:Response):Promise<Uint8Array> {
  const reader=response.body?.getReader(); if(!reader) return new Uint8Array();
  const chunks:Uint8Array[]=[]; let size=0;
  try {while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>bytesLimit){await reader.cancel();throw Error('Document exceeds web byte limit');}chunks.push(value);}}
  finally {reader.releaseLock();}
  return Buffer.concat(chunks);
}
function canonical(raw:string,base:URL):URL | undefined {
  try {const u=new URL(raw,base);u.hash='';if(u.origin===base.origin && /^https?:$/.test(u.protocol) && !u.username && !u.password)return u;}catch { /* malformed href */ }
}
export class WebSourceReader implements SourceReader {
  async read(source:Source,signal?:AbortSignal):Promise<Page[]> {
    const seed=new URL(source.uri), policyUrl=new URL('/robots.txt',seed);
    let policyResponse=await fetchPage(policyUrl,signal);
    for(let i=0;policyResponse.status>=300 && policyResponse.status<400 && i<5;i++){
      const loc=policyResponse.headers.get('location');const next=loc && canonical(loc,new URL(policyResponse.url));
      await policyResponse.body?.cancel();
      if(!next)throw Error('Robots policy redirects outside the selected origin');
      policyResponse=await fetchPage(next,signal);
    }
    if(!policyResponse.ok && ![404,410].includes(policyResponse.status)) throw Error('Cannot load robots policy: HTTP '+policyResponse.status);
    const rules=robotsParser(policyUrl.href,policyResponse.ok?new TextDecoder().decode(await limited(policyResponse)):'');
    const queue=[{url:seed,depth:0}], seen=new Set<string>(), pages:Page[]=[];
    let fetched=0;
    for(let i=0;i<queue.length && fetched<source.pages;i++) {
      let {url,depth}=queue[i]; if(seen.has(url.href))continue;
      let response:Response|undefined;
      for(let hop=0;hop<=5;hop++){
        if(seen.has(url.href) || rules.isAllowed(url.href,agent)===false)break;
        seen.add(url.href);
        response=await fetchPage(url,signal);
        if(response.status<300 || response.status>=400)break;
        const loc=response.headers.get('location');const next=loc && canonical(loc,url);
        await response.body?.cancel();response=undefined;
        if(!next)break;
        url=next;
      }
      if(!response) {if(i===0)throw Error('Seed excluded by robots or redirect policy');continue;}
      if(!response.ok) throw Error('Source returned HTTP '+response.status+' for '+url.pathname);
      fetched++;
      const mime=response.headers.get('content-type')??'';
      const bytes=await limited(response);
      if(mime.includes('pdf') || /\.pdf$/i.test(url.pathname)) {pages.push(...await parseDocument(bytes,url.href,url.pathname.split('/').pop()!,mime)); continue;}
      if(mime && !/html|text\/plain/i.test(mime))continue;
      if(mime.includes('text/plain')){pages.push(...await parseDocument(bytes,url.href,url.pathname,mime));continue;}
      const doc=htmlDocument(new TextDecoder().decode(bytes),url.href,url.pathname);
      if(!doc.noindex)pages.push(doc.page);
      if(depth>=source.depth)continue;
      for(const href of doc.links){
        const next=canonical(href,url);
        if(next && !seen.has(next.href) && !/\.(?:png|jpe?g|svg|css|js|zip|webp|ico)$/i.test(next.pathname))queue.push({url:next,depth:depth+1});
      }
    }
    return pages;
  }
}
