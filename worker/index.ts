/// <reference types="@cloudflare/workers-types" />
import mediaPaths from './media-manifest.json';
import downloads from './download-manifest.json';
import tokenIds from './token-ids.json';
import { getOwnership, refreshTransfers, OwnershipError, type OwnerEnv } from './ownership';

type Env=OwnerEnv&{ASSETS:Fetcher;SITE_ORIGIN:string};
const allowedMedia=new Set(mediaPaths),knownTokens=new Set(tokenIds);
const mime:Record<string,string>={glb:'model/gltf-binary',webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',zip:'application/zip'};
const json=(data:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
function addHeaders(response:Response){const result=new Response(response.body,response);result.headers.set('X-Content-Type-Options','nosniff');result.headers.set('Referrer-Policy','strict-origin-when-cross-origin');result.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');result.headers.set('X-Frame-Options','DENY');return result;}
async function media(request:Request,env:Env,ctx:ExecutionContext,path:string) {
  if(!allowedMedia.has(path))return new Response('Not found',{status:404});
  const cache=(caches as unknown as {default:Cache}).default,cacheKey=new Request(new URL(path,request.url),{method:'GET'});
  const cached=await cache.match(new Request(cacheKey,{headers:request.headers}));if(cached)return request.method==='HEAD'?new Response(null,cached):cached;
  const object=await env.MEDIA.get(path.slice(7),{onlyIf:request.headers});
  if(!object){const local=await env.ASSETS.fetch(request);if(local.ok&&!local.headers.get('Content-Type')?.includes('text/html'))return local;return new Response('Not found',{status:404});}
  const headers=new Headers({'Content-Type':mime[path.split('.').pop()||'']||'application/octet-stream','Cache-Control':'public, max-age=31536000, immutable','ETag':object.httpEtag,'X-Content-Type-Options':'nosniff'});
  const filename=(downloads as Record<string,string>)[path];
  if(filename)headers.set('Content-Disposition',`attachment; filename="${filename}"`);
  if(!('body' in object))return new Response(null,{status:request.headers.has('If-Match')||request.headers.has('If-Unmodified-Since')?412:304,headers});
  const range=request.headers.get('Range');
  if(range){
    const match=range.match(/^bytes=(\d*)-(\d*)$/);if(!match)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${object.size}`}});
    const start=match[1]?Number(match[1]):Math.max(0,object.size-Number(match[2]));const end=match[1]?(match[2]?Math.min(Number(match[2]),object.size-1):object.size-1):object.size-1;
    if(start>end||start>=object.size)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${object.size}`}});
    await object.body.cancel();const partial=await env.MEDIA.get(path.slice(7),{range:{offset:start,length:end-start+1}});if(!partial)return new Response('Not found',{status:404});
    headers.set('Accept-Ranges','bytes');headers.set('Content-Range',`bytes ${start}-${end}/${object.size}`);headers.set('Content-Length',String(end-start+1));return new Response(request.method==='HEAD'?null:partial.body,{status:206,headers});
  }
  headers.set('Accept-Ranges','bytes');
  headers.set('Content-Length',String(object.size));const response=new Response(request.method==='HEAD'?null:object.body,{headers});
  if(request.method==='GET')ctx.waitUntil(cache.put(cacheKey,response.clone()));return response;
}
async function artwork(request:Request,env:Env,ctx:ExecutionContext,id:number) {
  if(!knownTokens.has(id))return new Response('Not found',{status:404});
  const localResponse=await env.ASSETS.fetch(new Request(new URL('/data/artwork-local.json',request.url)));
  if(localResponse.ok&&localResponse.headers.get('Content-Type')?.includes('application/json')){
    const local=(await localResponse.json() as Record<string,string>)[String(id)];
    if(local&&allowedMedia.has(local))return media(request,env,ctx,local);
  }
  const key='artwork/'+id+'.jpeg';const stored=await env.MEDIA.get(key);
  if(stored)return new Response(request.method==='HEAD'?null:stored.body,{headers:{'Content-Type':stored.httpMetadata?.contentType||'image/jpeg','Cache-Control':'public,max-age=86400','ETag':stored.httpEtag,'X-Content-Type-Options':'nosniff'}});
  const sources=await env.ASSETS.fetch(new Request(new URL('/data/artwork-sources.json',request.url)));if(!sources.ok)return new Response('Image unavailable',{status:503});
  const source=(await sources.json() as Record<string,string>)[String(id)];let url:URL;try{url=new URL(source);}catch{return new Response('Image unavailable',{status:503});}
  if(url.protocol!=='https:'||!(url.hostname==='arweave.net'||url.hostname.endsWith('.arweave.net')))return new Response('Image unavailable',{status:503});
  const canonical=new URL(url);canonical.hostname='arweave.net';
  for(const upstream of [url,canonical]){
    try{
      const response=await fetch(upstream,{signal:AbortSignal.timeout(12000)});
      if(!response.ok){await response.body?.cancel();continue;}
      if(Number(response.headers.get('Content-Length')||0)>12*1024*1024){await response.body?.cancel();continue;}
      const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>12*1024*1024)continue;
      const contentType=bytes[0]===255&&bytes[1]===216?'image/jpeg':bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?'image/png':null;
      if(!contentType)continue;
      // Arweave gateways sometimes serve valid JPEGs as application/octet-stream.
      // Verify the file signature rather than rejecting those source originals.
      ctx.waitUntil(env.MEDIA.put(key,bytes,{httpMetadata:{contentType}}).catch(()=>{}));
      return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':contentType,'Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'}});
    }catch{/* Try the canonical gateway for the same immutable image transaction. */}
  }
  return new Response('Image unavailable',{status:502});
}
export default {
  async fetch(request:Request,env:Env,ctx:ExecutionContext):Promise<Response> {
    const url=new URL(request.url);
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
    try {
      if(url.pathname==='/api/health')return json({status:'ok',application:'to-dream-is-to-drift',ownership:!!env.MEDIA});
      if(url.pathname==='/api/ownership'){
        const owner=url.searchParams.get('owner')||'';
        const result=await getOwnership(env,owner);
        return json(result,200,{'Cache-Control':result.stale?'no-store':'public, max-age=60'});
      }
      if(url.pathname.startsWith('/api/artwork/')){const number=url.pathname.slice(13);if(!/^\d+$/.test(number))return new Response('Not found',{status:404});return await artwork(request,env,ctx,Number(number));}
      if(url.pathname.startsWith('/api/'))return json({error:'Not found'},404);
      if(url.pathname.startsWith('/media/'))return await media(request,env,ctx,url.pathname);
      return addHeaders(await env.ASSETS.fetch(request));
    } catch(error) {
      if(error instanceof OwnershipError)return json({error:error.message},error.status);
      console.error('Request failed',{path:url.pathname,name:error instanceof Error?error.name:'UnknownError'});
      return url.pathname.startsWith('/api/')?json({error:'The register is temporarily unavailable. Try again.'},503):new Response('Temporarily unavailable',{status:503});
    }
  },
  async scheduled(_event:ScheduledController,env:Env,ctx:ExecutionContext) {
    ctx.waitUntil(refreshTransfers(env).then(snapshot=>{console.log('Ownership snapshot refreshed',{block:snapshot.blockNumber,tokens:Object.keys(snapshot.owners).length});}).catch(error=>{console.error('Ownership refresh failed; previous snapshot retained',{name:error instanceof Error?error.name:'UnknownError'});}));
  }
};
