import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {weaponFits,weaponFit} from '../src/engine/weapon-fits.js';
import {data,drifterFixture} from './helpers/drifter-fixture.mjs';
import {geometryScene} from './helpers/suit-fixture.mjs';

const weapons=data.items.filter((item:any)=>item.category==='tools-weapons');

test('every weapon has an explicit artwork fit, including the unequipped variant and authored compositions',()=>{
 assert.equal(weapons.length,62);assert.equal(Object.keys(weaponFits).length,weapons.length);
 for(const item of weapons){const fit=weaponFits[item.id.split('/')[1]];assert(fit,item.id);if(fit.style==='authored')assert(item.composition?.full_body_override||item.composition?.is_hand_gesture);else{assert(fit.length>0&&fit.length<1.6,item.id);assert(fit.hand.every(Number.isFinite));}}
 assert.equal(weaponFits.candlestick.style,'upright');assert.equal(weaponFits['cove-carver'].style,'upright');assert.equal(weaponFits['nft-stampy'].style,'fist');
 assert(weaponFits.candlestick.length<weaponFits['bolt-harp'].length*.5,'A flare pistol must not become rifle-sized');
 assert(weaponFits['nft-hair-trigger'].length<weaponFits['nft-coil-gun'].length*.5);
 assert(weaponFits['nft-ultrarange-sniper'].length>weaponFits['nft-mystery-bottle'].length*3);
});

test('real model fits retain proportions, source records and finite carrying frames',async()=>{
 for(const item of weapons){
  const original=structuredClone(data.profileData.profiles[item.id]),model=await geometryScene(item.models[0]),bounds=new THREE.Box3().setFromObject(model),fit=weaponFit(item.id,bounds);
  assert(fit,item.id);if(fit.style==='authored')continue;
  const size=bounds.getSize(new THREE.Vector3());assert(Math.abs(size[fit.axis.slice(-1)]*fit.scale-fit.length)<1e-7,item.id);
  assert(fit.scale>0&&Number.isFinite(fit.scale)&&fit.rotation.every(Number.isFinite),item.id);
  const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(...fit.rotation.map(THREE.MathUtils.degToRad)));
  assert(Math.abs(rotation.length()-1)<1e-7,item.id);
  assert.deepEqual(data.profileData.profiles[item.id],original,'Imported fit records must remain reusable');
 }
});

test('220 carries a substantially smaller upright Candlestick with its muzzle pointing up and right',async()=>{
 const fixture=await drifterFixture(220),root=fixture.models[0],weapon=root.getObjectByName('tools-weapons/candlestick')!,model=await geometryScene(data.items.find((i:any)=>i.id==='tools-weapons/candlestick').models[0]);
 const size=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()),source=data.profileData.profiles['tools-weapons/candlestick'];
 const oldLength=size.x*source.scale[0],newLength=size.x*weapon.scale.x;
 assert(newLength<oldLength*.5);assert(newLength>.3);
 const muzzle=new THREE.Vector3(-1,0,0).transformDirection(weapon.matrixWorld),right=new THREE.Vector3(Math.cos(-25*Math.PI/180),0,-Math.sin(-25*Math.PI/180));
 assert(muzzle.y>.8,'The barrel must point upward');assert(muzzle.dot(right)>0,'The barrel must lean to the artwork’s right');
 for(const mode of ['still','idle','walk'])for(let i=0;i<96;i++){
  fixture.motion.apply(mode,i/96*(mode==='walk'?1.2:4));const rig=fixture.motion.getState().rigs[0];
  assert(rig.contacts.parts.every((p:any)=>p.unresolved.length===0));assert(Object.values(rig.grips).every((g:any)=>g.error<1e-6));
 }
});

test('large shoulder tools retain their backward carry and authored launchers retain their mounted fit',async()=>{
 const rifle=await drifterFixture(5),host=rifle.models[0].getObjectByName('tools-weapons/bolt-harp')!,muzzle=new THREE.Vector3(-1,0,0).transformDirection(host.matrixWorld);
 assert(muzzle.x<-.2&&muzzle.z<-.2&&muzzle.y>0,'The long gun should point behind the head over the shoulder');
 const launcher=await drifterFixture(2470),rig=launcher.motion.getState().rigs[0];assert.equal(rig.anchors['tools-weapons/kickback-bombshot'],'chest');
 const mounted=launcher.models[0].getObjectByName('tools-weapons/kickback-bombshot')!;assert(mounted.scale.toArray().every(n=>Math.abs(n-1)<1e-9));
});


test('asymmetric weapon parts follow their artwork direction rather than their longest bounding-box side',async()=>{
 const right=new THREE.Vector3(Math.cos(-25*Math.PI/180),0,-Math.sin(-25*Math.PI/180));
 for(const [id,token,point,expectedX]of [['tools-weapons/prongseat',1557,[-.28,.035,0],-1],['tools-weapons/nft-scout',3491,[.13,0,0],1]] as const){
  const fixture=await drifterFixture(token),host=fixture.models[0].getObjectByName(id)!,profile=data.profileData.profiles[id],local=new THREE.Vector3(...point).sub(new THREE.Vector3(...(profile.center||[0,0,0])));
  const hand=fixture.motion.getState().rigs[0].landmarks.leftHand,delta=host.localToWorld(local).sub(new THREE.Vector3(...hand));
  assert(delta.dot(right)*expectedX>0,id+' facing');
  if(token===1557)assert(delta.y>0,'Prongseat’s padded cluster belongs above the holding hand');
  else assert(delta.y<0,'Scout’s rear cap points down and to the right');
 }
});
