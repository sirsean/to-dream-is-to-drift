import fs from 'node:fs';import assert from 'node:assert/strict';
const origin=process.env.DRIFT_SITE_URL||'https://to-dream-is-to-drift.sirsean.me';
const checks=[];
async function fetchOk(path,options){const response=await fetch(origin+path,{signal:AbortSignal.timeout(30000),...options});assert.equal(response.status,200,path+' status '+response.status);checks.push({path,status:response.status});return response;}
for(const path of ['/','/equipment/helmets-masks/astromask','/drifters/42'])assert.match(await(await fetchOk(path)).text(),/To Dream Is To Drift/);
const data=await(await fetchOk('/data/catalogue.json')).json();assert.equal(data.items.length,335);assert.equal(data.tokens.length,3507);
assert(data.tokens.every(token=>token.original.startsWith('/media/')&&token.thumb.startsWith('/media/')),'Every Drifter has locally hosted artwork and thumbnail');
for(const id of [1,43,2470,3507]){const token=data.tokens.find(t=>t.id===id);for(const path of [token.original,token.thumb]){const image=await fetchOk(path,{method:'HEAD'});assert.match(image.headers.get('Content-Type'),/image\//);}}
const runtime=await(await fetchOk('/data/runtime/collection.json')).json();assert(runtime.every(item=>item.models.length===1));
const model=runtime.find(i=>i.id==='helmets-masks/astromask').models[0];const response=await fetchOk(model);assert.match(response.headers.get('Content-Type'),/model\/gltf-binary/);const bytes=new Uint8Array(await response.arrayBuffer());assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x46546c67);
const conditional=await fetch(origin+model,{headers:{'If-None-Match':response.headers.get('ETag')}});assert.equal(conditional.status,304);checks.push({path:model,check:'ETag',status:conditional.status});
const range=await fetch(origin+model,{headers:{Range:'bytes=0-11'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,12);checks.push({path:model,check:'Range',status:range.status});
const image=await fetchOk(data.items[0].original);assert.match(image.headers.get('Content-Type'),/image\//);await image.arrayBuffer();
const missing=await fetch(origin+'/media/unpublished.glb');assert.equal(missing.status,404);
const oldImageRoute=await fetchOk('/api/artwork/43');assert.match(oldImageRoute.headers.get('Content-Type'),/image\//);await oldImageRoute.arrayBuffer();
const snapshot=JSON.parse(fs.readFileSync('.local/ownership.json','utf8')),owner=snapshot.owners['42'];
for(const input of [owner,'vitalik.eth']){const result=await(await fetchOk('/api/ownership?owner='+encodeURIComponent(input))).json();assert.equal(result.complete,true);assert(Array.isArray(result.tokenIds));if(input===owner)assert(result.tokenIds.includes(42));checks.push({check:input===owner?'wallet':'ENS',tokens:result.tokenIds.length,block:result.blockNumber,stale:result.stale});}
const invalid=await fetch(origin+'/api/ownership?owner=0x123');assert.equal(invalid.status,400);
fs.writeFileSync('review/live-verification.json',JSON.stringify({passed:true,origin,verifiedAt:new Date().toISOString(),checks},null,2));console.log('PASS live domain, deep links, catalogue, LOD0 model, image, conditional/range delivery, wallet and ENS lookup.');
