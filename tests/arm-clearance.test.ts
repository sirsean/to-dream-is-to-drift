import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {poseSuitArm} from '../src/engine/appearance.js';import {createBody} from '../src/engine/body.js';import {createCharacterMotion} from '../src/engine/character-motion.js';import {drifterFixture} from './helpers/drifter-fixture.mjs';import {armSurfaceFixture} from './helpers/arm-fixture.mjs';
const profile={position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],center:[0,0,0]};
function model(points:number[][],material='cloth'){const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3)),mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({name:material})),root=new THREE.Group();root.add(mesh);return {root,mesh};}

test('relaxed arms hang outside the torso while maintaining articulated lengths and natural swing',()=>{
 const root=new THREE.Group();root.add(createBody());const motion=createCharacterMotion([root]);let min=Infinity,max=-Infinity;
 for(const mode of ['still','idle','walk'])for(let i=0;i<96;i++){motion.apply(mode,i/96*(mode==='walk'?1.2:4));const p=motion.getState().rigs[0].landmarks;for(const [side,sign]of [['left',1],['right',-1]]as const){assert(p[side+'Elbow'][0]*sign>.32);assert(p[side+'Hand'][0]*sign>.40);const d=(a:number[],b:number[])=>new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));assert(Math.abs(d(p[side+'Shoulder'],p[side+'Elbow'])-Math.hypot(.11,.315,.015))<1e-6);if(side==='right'&&mode==='walk'){min=Math.min(min,p.rightHand[2]);max=Math.max(max,p.rightHand[2]);}}}
 assert(max-min>.2,'The free arm must still swing naturally');
});

test('a sleeve reaching across the chest retains the skeleton side of the original garment',()=>{
 const pose={leftElbow:[.17,1.25,.29],leftHand:[-.10,1.18,.39],holdingSides:['left']},source=[[.49,.69,.035],[.48,.70,.04],[.50,.70,.03]],{root:garment,mesh}=model(source);
 poseSuitArm(garment,pose,profile);assert(mesh.geometry.attributes.position.getX(0)<0);assert.equal(mesh.geometry.attributes.garmentSide.getX(0),1);
 const root=new THREE.Group(),attachment=new THREE.Group();root.add(createBody({pose}));attachment.userData.itemId='test-suit';attachment.userData.motion={category:'suits'};attachment.add(garment);root.add(attachment);createCharacterMotion([root],{pose});
 const skinned=garment.children[0]as THREE.SkinnedMesh,weights=skinned.geometry.attributes.skinWeight,ids=skinned.geometry.attributes.skinIndex;
 for(let i=0;i<weights.count;i++)for(let j=0;j<4;j++)if(weights.getComponent(i,j)>.001){const bone=skinned.skeleton.bones[ids.getComponent(i,j)].name;assert(!bone.includes('right'),bone);}
});

test('878’s actual sleeves stay outside its torso through standing, idle and walking',async()=>{
 const fixture=await drifterFixture(878),surface=armSurfaceFixture(fixture.models[0]);let samples=0;
 for(const mode of ['still','idle','walk'])for(let i=0;i<48;i++){
  fixture.motion.apply(mode,i/48*(mode==='walk'?1.2:4));const rig=fixture.motion.getState().rigs[0],measurement=surface.measure(rig);samples+=measurement.checked;
  assert.equal(measurement.penetrations,0,JSON.stringify({mode,i,measurement}));
  assert(Object.values(rig.grips).every((g:any)=>g.error<1e-6));assert(rig.contacts.parts.every((p:any)=>!p.unresolved.length));
 }
 assert(samples>100000);
});
