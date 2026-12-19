import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as THREE from 'three';
import {detachedSleeveRegions} from '../src/engine/garment-regions.js';
import {drifterFixture} from './helpers/drifter-fixture.mjs';

test('detached sleeves retain their complete source region across triangle and material seams',()=>{
 const root=new THREE.Group(),parts:{mesh:THREE.Mesh,side:number}[]=[];
 const box=(size:number[],position:number[],side:number)=>{
  const geometry=new THREE.BoxGeometry(...size as [number,number,number]).toNonIndexed();geometry.translate(...position as [number,number,number]);
  // Separate every face into its own primitive, as a GLB material split can do.
  const source=geometry.attributes.position;
  for(let start=0;start<source.count;start+=6){const face=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(Array.from(source.array).slice(start*3,(start+6)*3),3)),mesh=new THREE.Mesh(face);root.add(mesh);parts.push({mesh,side});}
 };
 box([.5,.7,.28],[0,1.1,0],0);box([.30,.74,.20],[.37,1.07,0],1);box([.30,.74,.20],[-.37,1.07,0],-1);
 box([.012,.012,.012],[.51,.75,0],1);root.updateMatrixWorld(true);
 const regions=detachedSleeveRegions(root,new THREE.Matrix4());
 for(const {mesh,side}of parts)assert([...regions.get(mesh)!].every(value=>value===side));
 const joined=new THREE.Group();joined.add(new THREE.Mesh(new THREE.BoxGeometry(1.1,.8,.3)));joined.updateMatrixWorld(true);
 assert.equal(detachedSleeveRegions(joined,new THREE.Matrix4()).size,0,'Joined garments must keep their existing spatial fitting');
});

test('878’s sleeves keep welded seams and bounded cloth strain throughout a complete stride',async()=>{
 const fixture=await drifterFixture(878),root=fixture.models[0];fixture.motion.apply('still',0);root.updateMatrixWorld(true);
 const vertices:any[]=[],edges:any[]=[],coincident=new Map<string,any[]>();let forearmVertices=0;
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||!mesh.geometry.attributes.garmentSleeve)return;
  const a=mesh.geometry.attributes,index=mesh.geometry.index,local:any[]=[];
  for(let i=0;i<a.position.count;i++){
   const rest=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld),vertex={mesh,index:i,rest,point:rest.clone(),along:a.garmentArmT.getX(i),weight:a.garmentSleeve.getX(i)};
   local.push(vertex);vertices.push(vertex);
   if(vertex.weight>.05){const key=rest.toArray().map(n=>Math.round(n*1e5)).join(',');if(!coincident.has(key))coincident.set(key,[]);coincident.get(key)!.push(vertex);}
   if(vertex.weight>.99&&vertex.along>1.1&&vertex.along<1.9){
    forearmVertices++;
    for(let j=0;j<4;j++)if(a.skinWeight.getComponent(i,j)>.001)assert(/(?:Arm|Forearm|Hand)$/.test(mesh.skeleton.bones[a.skinIndex.getComponent(i,j)].name),'An established forearm must not be pulled by the hips or torso');
   }
  }
  for(let i=0;i<(index?.count||a.position.count);i+=3)for(let j=0;j<3;j++){
   const first=local[index?index.getX(i+j):i+j],second=local[index?index.getX(i+(j+1)%3):i+(j+1)%3];
   if(first.weight<.01&&second.weight<.01)continue;
   const length=first.rest.distanceTo(second.rest);if(length>.001)edges.push({first,second,length,forearm:[first,second].every(v=>v.weight>.99&&v.along>1.1&&v.along<1.8)});
  }
 });
 const seams=[...coincident.values()].filter(group=>group.length>1);let maxStrain=0,maxForearmStrain=0,maxSeamGap=0,forearmEdges=edges.filter(e=>e.forearm).length;
 for(let i=0;i<96;i++){
  fixture.motion.apply('walk',i/96*1.2);root.updateMatrixWorld(true);
  for(const v of vertices)v.mesh.getVertexPosition(v.index,v.point).applyMatrix4(v.mesh.matrixWorld);
  for(const {first,second,length,forearm}of edges){const strain=Math.abs(first.point.distanceTo(second.point)/length-1);maxStrain=Math.max(maxStrain,strain);if(forearm)maxForearmStrain=Math.max(maxForearmStrain,strain);}
  for(const group of seams)for(let j=1;j<group.length;j++)maxSeamGap=Math.max(maxSeamGap,group[0].point.distanceTo(group[j].point));
 }
 const result={maxStrain,maxForearmStrain,maxSeamGap,edges:edges.length,forearmEdges,forearmVertices,seams:seams.length,frames:96};
 if(process.env.DRIFT_SLEEVE_AUDIT)fs.writeFileSync(process.env.DRIFT_SLEEVE_AUDIT,JSON.stringify(result,null,2));
 assert(forearmEdges>2000&&forearmVertices>500&&seams.length>1000,JSON.stringify(result));
 assert(maxSeamGap<1e-6,JSON.stringify(result));assert(maxStrain<.40,JSON.stringify(result));assert(maxForearmStrain<.15,JSON.stringify(result));
});
