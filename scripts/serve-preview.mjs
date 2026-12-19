import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {Readable} from 'node:stream';
const root=process.cwd(),port=Number(process.env.PORT||5190);
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',json:'application/json',glb:'model/gltf-binary',webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',txt:'text/plain',zip:'application/zip'};
http.createServer(async(request,response)=>{
  let pathname;try{pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);}catch{response.writeHead(400).end();return;}
  if(!['GET','HEAD'].includes(request.method)){response.writeHead(405).end();return;}
  const original=pathname.match(/^\/api\/artwork\/(\d+)$/);
  if(original){for(const candidate of [path.join(root,'.local/artwork-cache',original[1]+'.jpeg'),path.join(root,'../assets/nft-reference/full',original[1]+'.jpeg')])if(fs.existsSync(candidate)){response.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':fs.statSync(candidate).size});fs.createReadStream(candidate).pipe(response);return;}}
  if(pathname.startsWith('/api/')){try{const upstream=await fetch('http://127.0.0.1:8807'+request.url,{signal:AbortSignal.timeout(30000)});response.writeHead(upstream.status,Object.fromEntries(upstream.headers));if(upstream.body)Readable.fromWeb(upstream.body).pipe(response);else response.end();}catch{response.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:'The local API is unavailable.'}));}return;}
  const base=path.join(root,pathname.startsWith('/media/')?'public':'dist');let file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(base+path.sep)){response.writeHead(403).end();return;}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){if(!path.extname(pathname))file=path.join(root,'dist/index.html');else{response.writeHead(404).end('Not found');return;}}
  response.writeHead(200,{'Content-Type':mime[path.extname(file).slice(1)]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':'no-cache'});if(request.method==='HEAD')response.end();else fs.createReadStream(file).pipe(response);
}).listen(port,'127.0.0.1',()=>console.log('Production preview: http://127.0.0.1:'+port));
