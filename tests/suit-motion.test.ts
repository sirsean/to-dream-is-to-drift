import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {poseSuitArm} from '../src/engine/appearance.js';
import {createCharacterMotion} from '../src/engine/character-motion.js';
import {suitGaitFits,suitHemFit} from '../src/engine/suit-gaits.js';
import {suits,suitFixture,auditGait,ClothCollider} from './helpers/suit-fixture.mjs';

const results:any[]=[];

test('every current suit has an explicitly reviewed gait fit',()=>{
 assert.equal(suits.length,47);
 assert.deepEqual(Object.keys(suitGaitFits).sort(),suits.map((s:any)=>s.id).sort());
});

for(const item of suits)test(item.name+': natural stride clears its actual LOD0 garment throughout the walk',async()=>{
 const fixture=await suitFixture(item),{motion,cloth}=fixture;
 for(const mesh of cloth){
  const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.skinWeight,ids=mesh.geometry.attributes.skinIndex,sleeves=mesh.geometry.attributes.garmentSleeve;
  for(let i=0;i<p.count;i++){
   const rest=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
   for(let j=0;j<4;j++)if(w.getComponent(i,j)>0){
    const bone=mesh.skeleton.bones[ids.getComponent(i,j)].name;
    assert(!/Thigh|Shin|Foot/.test(bone),'A continuous garment must not follow separate legs');
    if(rest.y<.9&&sleeves.getX(i)===0)assert(!/Arm|Hand/.test(bone),'A nearby wrist must not pull the hem');
   }
  }
 }
 const r=auditGait(fixture,{frames:192});
 assert(r.gait.natural);assert.notEqual(r.gait.fit,'unreviewed');
 assert(r.samples>10000);
 assert(r.minimumClearance>.004,'At least 4 mm radial clearance is required: '+JSON.stringify(r));
 assert.equal(r.intersections,0,'A leg or pelvis triangle edge intersected the garment');
 assert(r.hemDrift>.001&&r.hemDrift<.012,'The hem must sway a little without large excursions: '+r.hemDrift);
 assert(r.hemStrain<(r.gait.fit==='armor'?.02:.06),'The lower panels flexed too far: '+r.hemStrain);
 assert(r.rimStrain<1e-5,'The lower rim stretched: '+r.rimStrain);
 assert(r.floorError<1e-5,'A boot penetrated the floor');
 assert(r.stanceError<.002,'The stance foot must stay planted');
 assert(r.maximumLift>.03,'The heel must lift visibly');
 assert(r.kneeBendDegrees>30,'The swing knee must flex');
 assert(r.footTravel>.25,'The stride must be longer than the previous short step');
 motion.apply('walk',0);const start=motion.getState().rigs[0].landmarks;motion.apply('walk',1.2);
 for(const [name,point]of Object.entries(start))assert(new THREE.Vector3(...point as number[]).distanceTo(new THREE.Vector3(...motion.getState().rigs[0].landmarks[name]))<1e-6,'The walk must loop smoothly');
 results.push(r);console.log(JSON.stringify({id:r.id,clearanceMm:r.minimumClearance*1000,kneeBend:r.kneeBendDegrees,footTravel:r.footTravel}));
 // Release GPU-independent copies promptly when auditing the entire collection.
 fixture.root.traverse((o:any)=>{if(o.isMesh){o.geometry.dispose();for(const material of [o.material].flat())material.dispose();}});
});

test.after(()=>{
 if(process.env.DRIFT_SUIT_AUDIT)fs.writeFileSync(process.env.DRIFT_SUIT_AUDIT,JSON.stringify({passed:results.length===suits.length,suits:results.length,walkFramesPerSuit:192,results},null,2)+'\n');
});

test('the accelerated cloth collider agrees with Three raycasting and finite segments',()=>{
 const geometry=new THREE.SphereGeometry(.2,24,16),p=geometry.attributes.position,indices=geometry.index!,triangles=[];
 for(let i=0;i<indices.count;i+=3)triangles.push([0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,indices.getX(i+j))));
 const collider=new ClothCollider(triangles),mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})),ray=new THREE.Raycaster();
 for(const shift of [0,.07]){
 if(shift){for(const triangle of triangles)for(const vertex of triangle)vertex.x+=shift;collider.refit();mesh.position.x=shift;mesh.updateMatrixWorld(true);}
 for(let i=0;i<48;i++){
  const origin=new THREE.Vector3((i%3-1)*.25,Math.sin(i)*.1,0),direction=new THREE.Vector3(Math.sin(i*.8),Math.cos(i*.8),.3).normalize();ray.set(origin,direction);
  const expected=ray.intersectObject(mesh,false)[0]?.distance??Infinity,actual=collider.distance(ray.ray);
  assert(expected===actual||Math.abs(expected-actual)<1e-7);
  assert.equal(collider.distance(ray.ray,.01),expected<.01?actual:Infinity);
 }}
});

test('suit-hosted markings share the swaying hem without slipping',()=>{
 const profile={position:[0,1.1,0],rotation:[0,0,0],scale:[1,1,1]},root=new THREE.Group();
 for(const [id,category,hostId]of [['nft-suits/tank','suits',undefined],['test-marking','surface-details','nft-suits/tank']]){
  const attachment=new THREE.Group(),model=new THREE.Group(),geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-.21,-.31,.1,.21,-.31,.1,0,-.25,.13],3));
  model.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial()));poseSuitArm(model,{},profile,{fitHem:true,...suitHemFit('nft-suits/tank')});attachment.add(model);
  attachment.position.set(...profile.position);attachment.userData.itemId=id;attachment.userData.motion={category,hostId,position:profile.position};root.add(attachment);
 }
 const motion=createCharacterMotion([root]);
 for(const mode of ['still','idle','walk'])for(const time of [0,.3,.6,.9]){
  motion.apply(mode,time);const world:THREE.Vector3[][]=[];
  for(const id of ['nft-suits/tank','test-marking']){
   const attachment=root.children.find(a=>a.userData.itemId===id)!,mesh=attachment.children[0].children[0] as THREE.SkinnedMesh;
   world.push([0,1,2].map(i=>mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)));
  }
  for(let i=0;i<3;i++)assert(world[0][i].distanceTo(world[1][i])<1e-6,'The marking detached from its garment');
 }
});
