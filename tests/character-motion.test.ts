import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {createBody,bodyJoints,bodyCoverage} from '../src/engine/body.js';
import {createCharacterMotion} from '../src/engine/character-motion.js';
import {applyCarryPose} from '../src/engine/carry-pose.js';
import {solveLimb,walkFoot} from '../src/engine/limb-kinematics.js';
import {poseSuitArm,poseHandGesture} from '../src/engine/appearance.js';

const vector=(p:number[])=>new THREE.Vector3(...p);
const distance=(a:number[],b:number[])=>vector(a).distanceTo(vector(b));
const close=(a:number,b:number,tolerance=1e-6)=>assert(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);

test('natural steps lift the heel behind the body and join stance and swing without a velocity snap',()=>{
 const gait={natural:true,stride:.145,lift:.055,pitchScale:.85},step=(u:number)=>walkFoot(u,gait),epsilon=1e-5;
 const early=step(.7);assert(early.z<-.1);assert(early.lift>.05);
 assert(step(.8).lift<early.lift*.3,'The knee should extend after early swing');
 for(const boundary of [.6,1])for(const key of ['z','lift','pitch'] as const){
  const a=step(boundary-epsilon)[key],b=step(boundary)[key],c=step(boundary+epsilon)[key];
  assert(Math.abs(a-b)<.0001&&Math.abs(c-b)<.0001,'The foot path must be continuous');
  assert(Math.abs((b-a)/epsilon-(c-b)/epsilon)<.01,'The foot must not snap at toe-off or heel strike');
 }
 const a=step(.2),b=step(.3),c=step(.4);close(a.z-b.z,b.z-c.z);
});

test('each garment selects its fitted natural gait and Vayon retains its reviewed stride',()=>{
 const ranges=new Set();
 for(const id of ['suits/vayon-worksuit','nft-suits/tank','suits/kreegal-cloak','suits/fursuit','suits/gutter-shirt','suits/prongshell']){
  const root=new THREE.Group(),attachment=new THREE.Group();
  attachment.userData.itemId=id;attachment.userData.motion={category:'suits'};
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(.4,.3,.24),new THREE.MeshStandardMaterial());mesh.position.y=.93;attachment.add(mesh);root.add(attachment);
  const motion=createCharacterMotion([root]),gait=motion.getState().rigs[0].gait;
  assert.equal(gait.natural,true);assert.notEqual(gait.fit,'unreviewed');ranges.add(gait.stride);
  if(id==='suits/vayon-worksuit'){assert.equal(gait.stride,.145);assert.equal(gait.lift,.055);}
 }
 assert.equal(ranges.size,6);
});

test('hem sway is continuous, keeps the rim joined, and settles outside walking',()=>{
 const root=new THREE.Group(),attachment=new THREE.Group(),geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([-.2,.76,.12,.2,.76,.12,0,1.02,.12],3));
 attachment.userData.itemId='suits/vayon-worksuit';attachment.userData.motion={category:'suits'};
 attachment.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial()));root.add(attachment);
 const motion=createCharacterMotion([root]),mesh=attachment.children[0] as THREE.SkinnedMesh;
 const rimLength=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,0).distanceTo(new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,1));
 for(const time of [0,.1,.3,.6,.9,1.2]){
  motion.apply('walk',time);assert(motion.getState().rigs[0].hem.enabled);
  close(mesh.getVertexPosition(0,new THREE.Vector3()).distanceTo(mesh.getVertexPosition(1,new THREE.Vector3())),rimLength,1e-6);
 }
 const epsilon=1e-5,rotation=(t:number)=>{motion.apply('walk',t);return motion.getState().rigs[0].hem.rotation;};
 assert(rotation(0)[2]<0&&rotation(.6)[2]>0,'The cloth must retain the preceding hip lean as the hips cross the center');
 const a=rotation(1.2-epsilon),b=rotation(0),c=rotation(epsilon);
 for(let i=0;i<3;i++){assert(Math.abs(a[i]-b[i])<1e-5);assert(Math.abs((b[i]-a[i])/epsilon-(c[i]-b[i])/epsilon)<.001);}
 for(const mode of ['still','idle']){motion.apply(mode,.3);assert(motion.getState().rigs[0].hem.rotation.every((v:number)=>Math.abs(v)<1e-10));}
 const weights=mesh.geometry.attributes.skinWeight,ids=mesh.geometry.attributes.skinIndex;
 for(let j=0;j<4;j++)if(weights.getComponent(2,j)>0)assert.notEqual(mesh.skeleton.bones[ids.getComponent(2,j)].name,'preview:hem','The waist must remain anchored');
});

test('suit-covered shoulders and arms cannot protrude through their sleeves in any animation',()=>{
 const items=JSON.parse(fs.readFileSync(new URL('../public/data/runtime/collection.json',import.meta.url),'utf8'));
 const suits=items.filter((item:any)=>item.category==='suits');assert.equal(suits.length,47);
 for(const suit of suits){
  const coverage=bodyCoverage([suit]);assert(coverage.torso,suit.id);
  if(['nft-suits/tank','nft-suits/swillsuit'].includes(suit.id))continue;
  assert.equal(coverage.sleeves,'full',suit.id);
  const root=new THREE.Group();root.add(createBody({coverage}));const motion=createCharacterMotion([root]);
  for(const mode of ['still','idle','walk'])for(const time of [0,.15,.3,.6,.9,1.2]){
   motion.apply(mode,time);const names:string[]=[];root.traverse((o:any)=>{if(o.isMesh)names.push(o.name);});
   assert(!names.includes('Torso'),suit.id+' covered torso');
   for(const side of ['left','right']){
    for(const part of ['shoulder','upper arm','elbow','forearm'])assert(!names.includes(side+' '+part),suit.id+' covered '+part);
    assert(names.includes(side+' cuff underlayer'),suit.id+' wrist connection');
    assert(names.includes(side+' palm'),suit.id+' exposed hand');
   }
  }
 }
});

test('sleeveless and short-sleeve outfits preserve their exposed anatomy',()=>{
 for(const [id,sleeves]of [['nft-suits/tank','none'],['nft-suits/swillsuit','short']]){
  const coverage=bodyCoverage([{id,category:'suits'}]);assert.equal(coverage.sleeves,sleeves);
  const body=createBody({coverage});assert(!body.getObjectByName('Torso'));
  for(const side of ['left','right']){
   for(const part of ['elbow','forearm','palm'])assert(body.getObjectByName(side+' '+part),id+' exposed '+part);
   for(const part of ['shoulder','upper arm'])assert.equal(!!body.getObjectByName(side+' '+part),sleeves==='none',id+' '+part);
  }
 }
 const uncovered=bodyCoverage([{id:'helmets-masks/shutters',category:'helmets-masks'}]);
 assert.deepEqual(uncovered,{torso:false,sleeves:'none'});
 assert(createBody({coverage:uncovered}).getObjectByName('Torso'));
 assert.deepEqual(bodyCoverage([{id:'future-sleeveless',category:'suits',composition:{body_coverage:{sleeves:'none'}}}]),{torso:true,sleeves:'none'});
});

test('two-bone solving keeps segment lengths and a stable forward bend',()=>{
 for(const target of [[0,.1,0],[.1,-.7,.2],[0,-2,0]]){
  const origin=new THREE.Vector3(),result=solveLimb(origin,vector(target),.43,.43,new THREE.Vector3(0,-.4,1));
  close(origin.distanceTo(result.joint),.43);close(result.joint.distanceTo(result.end),.43);
  assert(result.joint.toArray().every(Number.isFinite));
  if(target[2]===0)assert(result.joint.z>=0);
 }
});

test('walking bends knees and elbows, preserves limb lengths, and keeps a supporting foot on the floor',()=>{
 const root=new THREE.Group();root.add(createBody());const motion=createCharacterMotion([root]);
 const boots:THREE.Mesh[]=[];root.traverse((o:any)=>{if(o.userData.footSupport)boots.push(o);});assert.equal(boots.length,2);
 let maximumKneeBend=0,maximumLift=0;
 for(let frame=0;frame<=72;frame++){
  motion.apply('walk',frame/72*1.2);const state=motion.getState().rigs[0],p=state.landmarks;
  let contact=Infinity;
  for(const [side,sign]of [['left',1],['right',-1]] as const){
   close(distance(p[side+'Hip'],p[side+'Knee']),distance(bodyJoints.hip(sign),bodyJoints.knee(sign)));
   close(distance(p[side+'Knee'],p[side+'Foot']),distance(bodyJoints.knee(sign),bodyJoints.ankle(sign)));
   close(distance(p[side+'Shoulder'],p[side+'Elbow']),distance(bodyJoints.shoulder(sign),bodyJoints.elbow(sign)));
   close(distance(p[side+'Elbow'],p[side+'Hand']),distance(bodyJoints.elbow(sign),bodyJoints.hand(sign)));
   const a=vector(p[side+'Hip']).sub(vector(p[side+'Knee'])),b=vector(p[side+'Foot']).sub(vector(p[side+'Knee']));
   maximumKneeBend=Math.max(maximumKneeBend,Math.PI-a.angleTo(b));
  }
  for(const boot of boots){let minimum=Infinity;const vertices=boot.geometry.attributes.position;
   for(let i=0;i<vertices.count;i++)minimum=Math.min(minimum,new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(boot.matrixWorld).y);
   assert(minimum>=-1e-5,'A boot penetrated the floor: '+minimum);contact=Math.min(contact,minimum);maximumLift=Math.max(maximumLift,minimum);
  }
  assert(contact<.002,'Both feet lost floor contact: '+contact);
 }
 assert(maximumKneeBend>.7,'The swing knee should visibly flex');assert(maximumLift>.1,'The swing foot should clear the floor');
 motion.apply('walk',0);const start=motion.getState().rigs[0].landmarks;motion.apply('walk',1.2);
 for(const [name,position]of Object.entries(start))close(distance(position,motion.getState().rigs[0].landmarks[name]),0);
});

function carryFixture(id='tools-weapons/roulette'){
 const p={center:[.02,.01,0],position:[-.7,.45,.035],rotation:[0,0,40],scale:[.65,.65,.65],anchor:[.6,.02,0],anchorTarget:[-.49,.69,.035]};
 if(id==='tools-weapons/nft-tone-sceptre'){p.anchor=[-.19,-.18,0];p.center=[0,0,0];p.rotation=[0,0,0];p.scale=[1,1,1];}
 const scene=new THREE.Group();scene.add(new THREE.Mesh(new THREE.BoxGeometry(1,.3,.1),new THREE.MeshStandardMaterial()));
 const spec=[{x:{id,category:'tools-weapons'},p:structuredClone(p)}];
 const pose=applyCarryPose(spec,[{status:'fulfilled',value:{scene}}]);
 const root=new THREE.Group();root.add(createBody({pose}));
 const entry=spec[0],a=new THREE.Group();a.userData.itemId=id;a.userData.motion={category:'tools-weapons',position:entry.p.position,anchorTarget:entry.p.anchorTarget,bone:entry.p.motionBone,grip:entry.p.motionGrip};
 a.position.set(...entry.p.position);a.rotation.set(...entry.p.rotation.map(THREE.MathUtils.degToRad));a.scale.set(...entry.p.scale);scene.position.set(...entry.p.center.map((n:number)=>-n));a.add(scene);root.add(a);
 return {root,pose,motion:createCharacterMotion([root],{pose})};
}

test('a raised weapon stays locked to its grip throughout standing, idle and walking',()=>{
 const {motion,pose}=carryFixture();assert.equal(pose.carryStyle,'shoulder');assert(pose.leftHand[1]>1.3);
 for(const mode of ['still','idle','walk'])for(const time of [0,.15,.3,.6,.9,1.2]){
  motion.apply(mode,time);const rig=motion.getState().rigs[0];assert.equal(rig.anchors['tools-weapons/roulette'],'leftHand');
  assert(rig.grips['tools-weapons/roulette'].error<1e-6);
 }
});

test('two-handed weapons keep the supporting hand on the moving weapon',()=>{
 const {motion,pose}=carryFixture('tools-weapons/nft-tone-sceptre');assert.equal(pose.carryStyle,'two-handed');
 for(let i=0;i<24;i++){motion.apply('walk',i/24*1.2);const grips=motion.getState().rigs[0].grips;assert(grips.support.error<1e-6);assert(grips['tools-weapons/nft-tone-sceptre'].error<1e-6);}
});

test('reviewed launcher poses are preserved and enclosed bodies do not get a walking limb cycle',()=>{
 const pose={leftElbow:[.43,1.13,.07],leftHand:[.46,1.38,.32],grip:'closed-left'};
 const root=new THREE.Group();root.add(createBody({pose}));const motion=createCharacterMotion([root],{pose});
 close(distance(motion.getState().rigs[0].landmarks.leftHand,pose.leftHand),0);
 assert.deepEqual(applyCarryPose([],[],{pose}),pose);
 const rigidRoot=new THREE.Group();rigidRoot.add(createBody());const rigid=createCharacterMotion([rigidRoot],{rigidOnly:true});
 rigid.apply('walk',.3);const points=rigid.getState().rigs[0].landmarks;
 close(distance(points.leftKnee,points.leftFoot),distance(bodyJoints.knee(1),bodyJoints.ankle(1)));
 assert.equal(rigid.getState().rigidOnly,true);
});

test('sleeve retargeting uses the attachment frame and keeps torso vertices fixed',()=>{
 const pose={leftElbow:[.42,1.14,.04],leftHand:[.42,1.38,.18]};
 const profile={position:[.03,1.10,.02],rotation:[0,12,0],scale:[.9,1.1,.95]};
 const frame=new THREE.Matrix4().compose(vector(profile.position),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,THREE.MathUtils.degToRad(12),0)),vector(profile.scale));
 const world=[[.49,.69,.035],[.38,1.06,.01],[0,1.3,.1]];
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(world.flatMap(p=>vector(p).applyMatrix4(frame.clone().invert()).toArray()),3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial()),model=new THREE.Group();model.add(mesh);poseSuitArm(model,pose,profile);
 const points=Array.from({length:3},(_,i)=>new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(frame).toArray());
 close(distance(points[0],pose.leftHand),0,1e-5);close(distance(points[1],pose.leftElbow),0,1e-5);close(distance(points[2],world[2]),0,1e-5);
});

test('authored hand gestures are raised without changing their finger geometry',()=>{
 const profile={position:[0,.69,.035],rotation:[0,0,0],scale:[1,1,1],center:[0,0,0]};
 const pose=applyCarryPose([{x:{composition:{is_hand_gesture:true}},p:profile}],[],{});
 const model=new THREE.Group(),geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([.49,0,0,.50,.08,.02,.46,.10,.01,-.49,0,0,-.50,.08,.02,-.46,.10,.01],3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());model.add(mesh);
 poseHandGesture(model,pose,profile);
 const points=mesh.geometry.attributes.position;
 for(const [start,side]of [[0,'left'],[3,'right']] as const){
  const wrist=new THREE.Vector3().fromBufferAttribute(points,start).add(vector(profile.position));close(wrist.distanceTo(vector(pose[side+'Hand'])),0);
  close(new THREE.Vector3().fromBufferAttribute(points,start).distanceTo(new THREE.Vector3().fromBufferAttribute(points,start+1)),Math.hypot(.01,.08,.02));
 }
});
