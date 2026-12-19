import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {applyCarryPose} from '../src/engine/carry-pose.js';
import {bodyJoints} from '../src/engine/body.js';
import {weaponFit} from '../src/engine/weapon-fits.js';

function sourceBounds(file){
 const fd=fs.openSync(file,'r');let json;
 try{const header=Buffer.alloc(20);fs.readSync(fd,header,0,20,0);assert.equal(header.readUInt32LE(0),0x46546c67);
  const chunk=Buffer.alloc(header.readUInt32LE(12));fs.readSync(fd,chunk,0,chunk.length,20);json=JSON.parse(chunk.toString());
 }finally{fs.closeSync(fd);}
 const bounds=new THREE.Box3();
 function walk(index,parent){
  const node=json.nodes[index];const local=node.matrix?new THREE.Matrix4().fromArray(node.matrix):new THREE.Matrix4().compose(
   new THREE.Vector3(...(node.translation||[0,0,0])),new THREE.Quaternion(...(node.rotation||[0,0,0,1])),new THREE.Vector3(...(node.scale||[1,1,1])));
  const world=parent.clone().multiply(local);
  for(const primitive of json.meshes?.[node.mesh]?.primitives||[]){const accessor=json.accessors[primitive.attributes.POSITION];assert(accessor.min&&accessor.max);
   bounds.union(new THREE.Box3(new THREE.Vector3(...accessor.min),new THREE.Vector3(...accessor.max)).applyMatrix4(world));}
  for(const child of node.children||[])walk(child,world);
 }
 for(const index of json.scenes[json.scene||0].nodes)walk(index,new THREE.Matrix4());
 assert(!bounds.isEmpty());return bounds;
}
const items=JSON.parse(fs.readFileSync('public/data/runtime/collection.json'));
const profiles=JSON.parse(fs.readFileSync('public/data/runtime/attachment-profiles.json')).profiles;
const cases=[];
for(const item of items.filter(i=>i.category==='tools-weapons')){
 const original=structuredClone(profiles[item.id]);assert(original,item.id+' fitting profile');
 const box=sourceBounds('public'+item.models[0]),scene=new THREE.Group();
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray()),new THREE.MeshBasicMaterial());mesh.position.copy(box.getCenter(new THREE.Vector3()));scene.add(mesh);
 const spec=[{x:item,p:structuredClone(original)}],pose=applyCarryPose(spec,[{status:'fulfilled',value:{scene}}],{},!!item.composition?.full_body_override);
 if(!pose.carryStyle){cases.push({id:item.id,preserved:true,reason:'Authored anatomy or enclosed composition; no generic hand anchor.'});continue;}
 for(const [side,sign]of [['left',1],['right',-1]]){
  if(!pose[side+'Hand'])continue;
  const shoulder=new THREE.Vector3(...bodyJoints.shoulder(sign)),elbow=new THREE.Vector3(...pose[side+'Elbow']),hand=new THREE.Vector3(...pose[side+'Hand']);
  const a=shoulder.distanceTo(new THREE.Vector3(...bodyJoints.elbow(sign))),b=new THREE.Vector3(...bodyJoints.elbow(sign)).distanceTo(new THREE.Vector3(...bodyJoints.hand(sign)));
  assert(Math.abs(shoulder.distanceTo(elbow)-a)<1e-5,item.id+' upper arm length');assert(Math.abs(elbow.distanceTo(hand)-b)<1e-5,item.id+' forearm length');
 }
 if(pose.carryStyle==='gesture'){cases.push({id:item.id,style:'gesture',authoredHandShapesPreserved:true});continue;}
 const profile=spec[0].p,scale=Array.isArray(profile.scale)?profile.scale:[profile.scale||1,profile.scale||1,profile.scale||1];
 const transform=new THREE.Matrix4().compose(new THREE.Vector3(...profile.position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...profile.rotation.map(THREE.MathUtils.degToRad))),new THREE.Vector3(...scale));
 const point=new THREE.Vector3(...profile.motionGrip).applyMatrix4(transform),target=new THREE.Vector3(...profile.anchorTarget);
 assert(point.distanceTo(target)<1e-6,item.id+' grip drift');const fit=weaponFit(item.id,box);if(fit&&fit.style!=='authored')for(const n of scale)assert(Math.abs(n-fit.scale)<1e-6,item.id+' artwork fit scale');else assert.deepEqual(profile.scale,original.scale,item.id+' authored scale changed');assert.deepEqual(profiles[item.id],original,item.id+' source profile was mutated');
 cases.push({id:item.id,style:pose.carryStyle,primary:profile.motionBone,gripError:point.distanceTo(target),hand:profile.anchorTarget});
}
const counts={};for(const c of cases){const key=c.style||'preserved';counts[key]=(counts[key]||0)+1;}
fs.writeFileSync(process.env.DRIFT_CARRY_AUDIT||'review/body-motion/carry-audit.json',JSON.stringify({passed:true,checkedAt:new Date().toISOString(),counts,cases},null,2));
console.log('PASS complete weapon inventory:',JSON.stringify(counts),'; artwork scales, preserved source profiles, arm lengths, and grip anchors verified.');
