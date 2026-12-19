import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const origin=process.env.DRIFT_SITE_URL||'https://to-dream-is-to-drift.sirsean.me';
const local=JSON.parse(fs.readFileSync('public/data/catalogue.json')).items.find(i=>i.id==='helmets-masks/shutters');
const model=JSON.parse(fs.readFileSync('public/data/runtime/collection.json')).find(i=>i.id===local.id);
const packageInfo=JSON.parse(fs.readFileSync('review/shutters/print-package.json'));
const checks=[];
async function get(path,options={}){
  const response=await fetch(origin+path,{signal:AbortSignal.timeout(45000),...options});
  assert.equal(response.status,200,path+' status');checks.push({path,status:response.status});return response;
}
const catalogue=await(await get('/data/catalogue.json')).json();
assert.deepEqual(catalogue.items.find(i=>i.id===local.id),local);
assert.equal(catalogue.tokens.filter(t=>t.equipmentIds.includes(local.id)).length,18);
const runtime=await(await get('/data/runtime/collection.json')).json();
assert.deepEqual(runtime.find(i=>i.id===local.id),model);
for(const view of local.views){const response=await get(view.image,{method:'HEAD'});assert.match(response.headers.get('Content-Type'),/^image\/webp/);}
const header=await get(model.models[0],{method:'HEAD'});
assert.equal(Number(header.headers.get('Content-Length')),model.bytes[0]);
assert.equal(header.headers.get('Content-Type'),'model/gltf-binary');
const range=await fetch(origin+model.models[0],{headers:{Range:'bytes=0-11'}});
assert.equal(range.status,206);const bytes=Buffer.from(await range.arrayBuffer());assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(8),model.bytes[0]);
const zip=await get(local.printable.url);
assert.equal(zip.headers.get('Content-Type'),'application/zip');
assert.equal(zip.headers.get('Content-Disposition'),'attachment; filename="'+local.printable.filename+'"');
const body=Buffer.from(await zip.arrayBuffer());assert.equal(body.length,local.printable.bytes);
assert.equal(createHash('sha256').update(body).digest('hex'),packageInfo.sha256);
fs.writeFileSync('review/shutters/live-http.json',JSON.stringify({passed:true,origin,verifiedAt:new Date().toISOString(),
  sharedModel:model.models[0],drifters:18,download:{filename:local.printable.filename,bytes:body.length,sha256:packageInfo.sha256},checks},null,2));
console.log('PASS published Shutters model, observation views, all 18 mappings, range delivery, and exact printable ZIP with attachment headers.');
