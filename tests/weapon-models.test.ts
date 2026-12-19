import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {geometryScene} from './helpers/suit-fixture.mjs';
import {weaponFit} from '../src/engine/weapon-fits.js';
import {weaponModelAssets} from '../scripts/weapon-model-assets.mjs';
const root=new URL('../',import.meta.url),read=(file:string)=>JSON.parse(fs.readFileSync(new URL(file,root),'utf8'));
const exports=read('sources/weapon-models/exports.json'),before=read('review/weapon-models/before-collection.json'),current=read('public/data/runtime/collection.json'),baseline=read('review/weapon-models/baseline.json');
const hash=(file:string)=>createHash('sha256').update(fs.readFileSync(new URL(file,root))).digest('hex');

test('refined weapons preserve longitudinal size, attachment records, carrying frames and unrelated equipment',async()=>{
 assert.equal(exports.items.length,59);
 const replacements=new Set(exports.items.map((r:any)=>r.id));
 for(const old of before){
  const item=current.find((r:any)=>r.id===old.id);assert(item,old.id);
  if(!replacements.has(old.id)){assert.deepEqual(item,old,old.id+' must be unchanged');continue;}
  const entry=exports.items.find((r:any)=>r.id===old.id),model=await geometryScene(item.models[0]),oldModel=await geometryScene(old.models[0]);
  const bounds=new THREE.Box3().setFromObject(model),prior=new THREE.Box3().setFromObject(oldModel),axis=entry.fitAxis;
  assert(Math.abs(bounds.min[axis]-prior.min[axis])<1e-6,old.id+' lower extent');assert(Math.abs(bounds.max[axis]-prior.max[axis])<1e-6,old.id+' upper extent');
  assert(Math.abs(weaponFit(old.id,bounds).scale-weaponFit(old.id,prior).scale)<1e-5,old.id+' carried scale');
  assert.equal(hash('public'+item.models[0]),entry.sha256);
 }
 for(const file of ['src/engine/weapon-fits.js','public/data/runtime/attachment-profiles.json'])assert.equal(hash(file),baseline.files[file],file);
});

test('878 has two separated solid instrument cylinders above the source grip',async()=>{
 const item=current.find((r:any)=>r.id==='tools-weapons/nft-the-penetrator'),model=await geometryScene(item.models[0]);model.updateMatrixWorld(true);
 const hits=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,y,1),new THREE.Vector3(0,0,-1),0,2).intersectObject(model,true);
 assert(hits(-.015,.065).length,'main cylinder');assert(hits(.065,.065).length,'parallel piston');
 assert.equal(hits(.032,.065).length,0,'The space between the source cylinders remains open');
 assert(hits(-.015,.30).length,'long flat needle bar');assert(hits(.075,-.052).length,'established hand grip');
});

test('full imports retain the reviewed replacements and their regenerated views',()=>{
 const source=weaponModelAssets(fileURLToPath(root),(file:string)=>file);
 assert.equal(source.size,59);
 for(const entry of exports.items){const item=source.get(entry.id);assert(item);assert.equal(item.models.length,1);assert.equal(item.triangles[0],entry.triangles);assert(item.views?.length>=4);assert(item.thumb);}
});
