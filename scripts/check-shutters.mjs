import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const source=JSON.parse(fs.readFileSync('sources/shutters/export.json'));
const catalogue=JSON.parse(fs.readFileSync('public/data/catalogue.json'));
const item=JSON.parse(fs.readFileSync('public/data/runtime/collection.json')).find(i=>i.id==='helmets-masks/shutters');
const bytes=fs.readFileSync('public'+item.models[0]);
assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const box=new THREE.Box3().setFromObject(gltf.scene),objects=[];let triangles=0;
gltf.scene.traverse(object=>{if(object.isMesh){objects.push(object.name);triangles+=(object.geometry.index?.count||object.geometry.attributes.position.count)/3;}});
assert.equal(objects.length,64);assert.equal(triangles,source.triangles);
assert.equal(objects.filter(name=>name.startsWith('Replacement_')).length,2);
assert(!objects.some(name=>/14_Dense|PRINT_|Fit_jig/.test(name)));
for(const side of ['min','max'])for(let i=0;i<3;i++)assert(Math.abs(box[side].getComponent(i)-source.bounds[side][i])<1e-6);
assert.equal(source.webSurfaceReduction.length,1);
assert(source.webSurfaceReduction[0].sampledBidirectionalMaxDistanceMm<.05);
assert.equal(catalogue.tokens.filter(t=>t.equipmentIds.includes(item.id)).length,18);
const printable=catalogue.items.find(i=>i.id===item.id).printable;
assert.equal(createHash('sha256').update(fs.readFileSync('public'+printable.url)).digest('hex'),JSON.parse(fs.readFileSync('review/shutters/print-package.json')).sha256);
fs.writeFileSync('review/shutters/geometry-check.json',JSON.stringify({passed:true,model:item.models[0],meshes:objects.length,triangles,
  bounds:{min:box.min.toArray(),max:box.max.toArray()},webSurfaceReduction:source.webSurfaceReduction,
  sourceCollections:source.collections,printPackageUnchanged:true},null,2));
console.log('PASS assembled source parts, revised eyes, measured web surface, attachment inventory, and unchanged printable ZIP.');
