import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {componentBoxes,transformBox,contactInterval,firstFreeDistance,overlaps} from '../src/engine/part-contacts.js';
import {weaponFits} from '../src/engine/weapon-fits.js';
import {drifterFixture,data,catalogue} from './helpers/drifter-fixture.mjs';

const box=(min:number[],max:number[])=>new THREE.Box3(new THREE.Vector3(...min),new THREE.Vector3(...max));
const identity=new THREE.Matrix4();

test('compound contacts preserve holes across material seams and bound every source vertex',()=>{
 const geometries=[-.3,.3].map(x=>new THREE.BoxGeometry(.1,.8,.1).translate(x,0,0));
 const geometry=mergeGeometries(geometries),boxes=componentBoxes(geometry);
 assert.equal(boxes.length,2);
 assert.equal(componentBoxes(geometry.toNonIndexed()).length,2);
 const p=geometry.attributes.position;
 for(let i=0;i<p.count;i++)assert(boxes.some(b=>b.clone().expandByScalar(1e-7).containsPoint(new THREE.Vector3().fromBufferAttribute(p,i))));
 const shapes=boxes.map(b=>transformBox(b,identity));
 assert.equal(overlaps(shapes,[transformBox(box([-.05,-.05,-.05],[.05,.05,.05]),identity)]).length,0);
 assert.equal(overlaps(shapes,[transformBox(box([.26,-.05,-.05],[.31,.05,.05]),identity)]).length,1);
});

test('masked source triangles do not leave invisible contact surfaces',()=>{
 const geometry=mergeGeometries([new THREE.BoxGeometry(.1,.1,.1),new THREE.BoxGeometry(.1,.1,.1).translate(2,0,0)]);
 geometry.setIndex(Array.from(geometry.index!.array).slice(0,36));
 const boxes=componentBoxes(geometry);assert.equal(boxes.length,1);assert(boxes[0].max.x<.1);
});

test('crowded decorative meshes keep a bounded conservative contact envelope',()=>{
 const geometry=mergeGeometries(Array.from({length:100},(_,i)=>new THREE.BoxGeometry(.003,.003,.003).translate((i%10)*.01,Math.floor(i/10)*.01,0)));
 const boxes=componentBoxes(geometry),p=geometry.attributes.position;
 assert(boxes.length<=32);
 for(let i=0;i<p.count;i++)assert(boxes.some(b=>b.clone().expandByScalar(1e-7).containsPoint(new THREE.Vector3().fromBufferAttribute(p,i))));
});

test('swept separating axes find contact, joined intervals and a real rest gap',()=>{
 const a=transformBox(box([-.1,-.1,-.1],[.1,.1,.1]),identity),b=transformBox(box([.05,-.1,-.1],[.25,.1,.1]),identity);
 const interval=contactInterval(a,b,new THREE.Vector3(-1,0,0),.003)!;
 assert(Math.abs(interval[1]-.053)<1e-7);
 assert.equal(firstFreeDistance([[-.2,.1],[.09,.2],[.3,.4]])>.2,true);
 const distance=firstFreeDistance([interval]);
 const moved=transformBox(box([-.1,-.1,-.1],[.1,.1,.1]),new THREE.Matrix4().makeTranslation(-distance,0,0));
 assert.equal(overlaps([moved],[b],.003).length,0);
 // Crossed slender bars intersect even though none of their vertices lies
 // inside the other bar. Arbitrary rotations and nonuniform scale are retained.
 const bar=box([-.5,-.01,-.01],[.5,.01,.01]);
 const x=transformBox(bar,identity),y=transformBox(bar,new THREE.Matrix4().compose(new THREE.Vector3(),new THREE.Quaternion().setFromEuler(new THREE.Euler(.3,.2,Math.PI/2)),new THREE.Vector3(1,2,.6)));
 assert.equal(overlaps([x],[y]).length,1);
});

test('129 keeps its real weapon clear of headgear, torso and pack without grip drift or arm stretch',async()=>{
 const fixture=await drifterFixture(129),motion=fixture.motion,root=fixture.models[0];
 const rig=()=>motion.getState().rigs[0];
 assert(rig().contacts.enabled);assert.equal(rig().weaponFit.id,'tools-weapons/roulette');
 const length=(a:number[],b:number[])=>new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));
 const rest=rig().landmarks,upper=length(rest.leftShoulder,rest.leftElbow),lower=length(rest.leftElbow,rest.leftHand);
 const weapon=root.getObjectByName('tools-weapons/roulette')!;
 const sourceBounds=data.profileData.profiles['tools-weapons/roulette'].bounds,expectedScale=weaponFits.roulette.length/(sourceBounds.max[0]-sourceBounds.min[0]);
 assert(weapon.scale.toArray().every(n=>Math.abs(n-expectedScale)<1e-6));
 for(const mode of ['still','idle','walk'])for(let frame=0;frame<192;frame++){
  motion.apply(mode,frame/192*(mode==='walk'?1.2:4));const state=rig(),p=state.landmarks;
  assert(state.contacts.parts.every((part:any)=>part.unresolved.length===0),`${mode} ${frame}`);
  assert(Object.values(state.grips).every((grip:any)=>grip.error<1e-6));
  assert(Math.abs(length(p.leftShoulder,p.leftElbow)-upper)<1e-6);
  assert(Math.abs(length(p.leftElbow,p.leftHand)-lower)<1e-6);
 }
 const sample=(t:number)=>{motion.apply('walk',t);return rig().landmarks.leftHand;};
 const a=sample(1.2-1e-5),b=sample(0),c=sample(1e-5);
 assert(length(a,b)<1e-5&&length(b,c)<1e-5);
 for(let i=0;i<3;i++)assert(Math.abs((b[i]-a[i])/1e-5-(c[i]-b[i])/1e-5)<.003);
 sample(.31);const expected=rig().landmarks;motion.apply('idle',2);sample(.31);assert.deepEqual(rig().landmarks,expected);
 // Viewer recentering and arbitrary actor rotation cannot invalidate contact
 // directions or detach the carried assembly.
 root.position.set(2,-.5,3);root.rotation.y=.7;
 for(let i=0;i<24;i++){sample(i/24*1.2);assert(rig().contacts.parts.every((part:any)=>part.unresolved.length===0));assert(Object.values(rig().grips).every((grip:any)=>grip.error<1e-6));}
});

for(const weapon of ['tools-weapons/nft-tone-sceptre','tools-weapons/nft-ultrarange-sniper'])test(weapon+' retains both grips after contact correction',async()=>{
 const id=catalogue.tokens.find((t:any)=>t.equipmentIds.includes(weapon)).id;
 const fixture=await drifterFixture(id),motion=fixture.motion;
 const host=fixture.models[0].getObjectByName(weapon)!,point=new THREE.Vector3(...motion.getState().rigs[0].grips.support.point),ray=new THREE.Raycaster();
 host.traverse((mesh:any)=>{if(mesh.isMesh)for(const material of [mesh.material].flat())material.side=THREE.DoubleSide;});
 const contact=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)].some(axis=>{ray.set(point.clone().addScaledVector(axis,.03),axis.clone().negate());ray.far=.031;return ray.intersectObject(host,true).some(hit=>hit.point.distanceTo(point)<.003);});
 assert(contact,'The supporting grip must touch the actual weapon surface');
 for(const mode of ['still','idle','walk'])for(let i=0;i<48;i++){
  motion.apply(mode,i/48*(mode==='walk'?1.2:4));const rig=motion.getState().rigs[0];
  assert(rig.contacts.parts.every((part:any)=>part.unresolved.length===0));
  assert(rig.grips.support,'A supporting grip must be present');
  assert(rig.grips.support.point[1]<rig.landmarks.head[1]-.1,'The supporting hand must stay below the face');
  assert(Object.values(rig.grips).every((grip:any)=>grip.error<.003),JSON.stringify(rig.grips));
 }
});
