import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mapNFT} from '../src/engine/traits.js';
const read=name=>JSON.parse(fs.readFileSync('public/data/'+name,'utf8'));
const catalogue=read('catalogue.json'),items=read('runtime/collection.json'),portraits=read('runtime/portrait-bindings.json'),registry=read('runtime/trait-coverage.json');
const manifest=JSON.parse(fs.readFileSync('review/import-manifest.json','utf8'));
const models=new Set();
const addModels=record=>{assert.equal(record.models.length,1,'LOD0 only: '+record.id);for(const model of record.models)models.add(model);};
for(const item of items){addModels(item);for(const variant of item.modelVariants||[])addModels(variant);}
for(const portrait of Object.values(portraits.portraits))addModels(portrait);
for(const effect of registry.scrawls.effects)addModels(effect);
assert.equal(models.size,399,'Reviewed LOD0 dependency inventory');
let checked=0,bytes=0;
for(const [url,record] of Object.entries(manifest.files)){
  const absolute=path.join('public',url),buffer=fs.readFileSync(absolute);assert.equal(buffer.length,record.bytes);assert.equal(createHash('sha256').update(buffer).digest('hex'),record.sha256,url);
  if(models.has(url)){assert.equal(buffer.readUInt32LE(0),0x46546c67,url);assert.equal(buffer.readUInt32LE(8),buffer.length,url);const gltf=JSON.parse(buffer.subarray(20,20+buffer.readUInt32LE(12)).toString());assert(!(gltf.buffers||[]).some(b=>b.uri&&!b.uri.startsWith('data:')),url);assert(!(gltf.images||[]).some(i=>i.uri&&!i.uri.startsWith('data:')),url);}
  checked++;bytes+=buffer.length;
}
let references=0;function checkReferences(value){if(typeof value==='string'&&value.startsWith('/media/')){assert(manifest.files[value],value);references++;}else if(Array.isArray(value))value.forEach(checkReferences);else if(value&&typeof value==='object')Object.values(value).forEach(checkReferences);}
checkReferences(catalogue);for(const name of fs.readdirSync('public/data/runtime'))checkReferences(read('runtime/'+name));
assert.equal(catalogue.items.length,335);assert.equal(catalogue.tokens.length,3507);assert(catalogue.items.every(i=>i.views.length>0),'Every equipment item has reviewed observation views');
const known=new Set(items.map(i=>i.id));
for(const token of catalogue.tokens){assert(token.equipmentIds.every(id=>known.has(id)),token.id);const mapped=mapNFT(token,items,registry,token.id);assert.deepEqual(mapped.unmapped,[],String(token.id));for(const id of token.equipmentIds)assert(catalogue.items.find(i=>i.id===id).tokenIds.includes(token.id),id);}
console.log(`PASS ${checked} hashed assets (${(bytes/2**20).toFixed(1)} MiB), ${models.size} LOD0 models, ${references} references, 335 plate libraries, and all 3,507 trait mappings.`);
fs.writeFileSync('review/asset-check.json',JSON.stringify({passed:true,checked,bytes,models:models.size,references,equipment:335,drifters:3507,checkedAt:new Date().toISOString()},null,2));
