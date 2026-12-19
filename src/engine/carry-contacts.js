import * as THREE from 'three';
import {rigidShapes,worldShapes,contactIntervals,firstFreeDistance,overlaps} from './part-contacts.js';
import {solveLimb,armBendPole} from './limb-kinematics.js';

const v=values=>new THREE.Vector3(...values);

// Contact groups are independent articulated assemblies. Details mounted on a
// weapon move with it; clothing layers and the hands gripping it are intentional
// contacts, not objects to push apart.
export function createCarryContacts({root,names,restLocal,attachments,anchors,bodyParts,aim,pose={}}){
 const held=attachments.filter(a=>/Hand$/.test(anchors.get(a))&&a.userData.motion?.category==='tools-weapons');
 if(!held.length)return {fit(){},resolve(){},state:()=>({enabled:false,parts:[]})};
 const obstacles=[];
 // Keep a forward-facing sightline clear as well as the physical head. A
 // weapon separated from the face by a few centimetres can still hide it.
 obstacles.push({box:new THREE.Box3(v([-.115,-.035,.015]),v([.115,.24,.8])),matrix:()=>names.head.matrixWorld,owner:'Face clearance'});
 for(const a of attachments)if(['head','chest','neck'].includes(anchors.get(a))&&!a.userData.motion?.fullBodyOverride)obstacles.push(...rigidShapes(a,a.userData.itemId));
 const gripping=new Set(pose.holdingSides||held.map(a=>anchors.get(a).slice(0,-4)));
 for(const mesh of bodyParts){
  const bone=mesh.userData.motionBone;
  if(!bone||[...gripping].some(side=>[side+'Arm',side+'Forearm',side+'Hand'].includes(bone)))continue;
  obstacles.push(...rigidShapes(mesh,mesh.name));
 }
 // Covered anatomy is omitted from the visible body. Retain a torso contact
 // envelope, fitted to the garment's actual nonsleeve vertices, in its place.
 root.updateMatrixWorld(true);
 for(const a of attachments.filter(a=>a.userData.motion?.category==='suits')){
  const box=new THREE.Box3(),inverse=names.chest.matrixWorld.clone().invert();
  a.traverse(mesh=>{if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position,sleeve=mesh.geometry.attributes.garmentSleeve;
   for(let i=0;i<p.count;i++){if(sleeve?.getX(i)>0)continue;const point=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);if(point.y<1.08||point.y>1.53||Math.abs(point.x)>.25)continue;box.expandByPoint(point.applyMatrix4(inverse));}
  });if(!box.isEmpty())obstacles.push({box,matrix:()=>names.chest.matrixWorld,owner:a.userData.itemId});
 }
 const groups=[...new Map(held.map(a=>[anchors.get(a),a])).values()].map(attachment=>{
  const bone=anchors.get(attachment),side=bone.slice(0,-4),sign=side==='left'?1:-1;
  const family=attachments.filter(a=>anchors.get(a)===bone),shapes=family.flatMap(a=>rigidShapes(a,a.userData.itemId));
  return {attachment,bone,side,sign,shapes,direction:new THREE.Vector3(sign,0,-1).normalize(),distance:0,angle:0,correction:0,contacts:[],unresolved:[]};
 });
 function snapshot(group){
  const binding=pose.supportGrip,host=binding&&attachments.find(a=>a.userData.itemId===binding.hostId);
  return {movers:worldShapes(group.shapes),obstacles:worldShapes(obstacles),hand:names[group.bone].getWorldPosition(new THREE.Vector3()),shoulder:names[group.side+'Arm'].getWorldPosition(new THREE.Vector3()),support:host?{point:host.localToWorld(v(binding.localPoint)),shoulder:names[binding.side+'Arm'].getWorldPosition(new THREE.Vector3()),length:restLocal[binding.side+'Forearm'].length()+restLocal[binding.side+'Hand'].length()}:null,head:names.head.getWorldPosition(new THREE.Vector3())};
 }
 function reachable(group,sample,offset){
  const length=restLocal[group.side+'Forearm'].length()+restLocal[group.bone].length();
  return sample.hand.clone().add(offset).distanceTo(sample.shoulder)<length-.0002;
 }
 function fit(samplePose){
  const samples=groups.map(()=>[]);
  for(const [mode,count,duration]of [['still',1,1],['idle',12,4],['walk',24,1.2]])for(let i=0;i<count;i++){
   samplePose(mode,i/count*duration);groups.forEach((g,j)=>samples[j].push(snapshot(g)));
  }
  const rootRotation=root.getWorldQuaternion(new THREE.Quaternion());
  const rotate=(sample,angle)=>{
   if(!angle)return sample;
   const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1).applyQuaternion(rootRotation),angle);
   return {...sample,movers:sample.movers.map(box=>{const edges=box.edges.map(e=>e.clone().applyQuaternion(q)),extent=new THREE.Vector3();for(const e of edges)extent.add(new THREE.Vector3(Math.abs(e.x),Math.abs(e.y),Math.abs(e.z)));return {...box,center:box.center.clone().sub(sample.hand).applyQuaternion(q).add(sample.hand),edges,extent};})};
  };
  groups.forEach((group,j)=>{
   if(samples[j].every(s=>overlaps(s.movers,s.obstacles,.006).length===0))return;
   const candidates=[],directions=[[0,0,-1],[1,0,0],[1,0,-1],[1,.5,-1],[1,1,0],[1,-.5,-1],[0,1,-1],[0,1,0],[1,0,1],[0,0,1],[1,1,1],[1,-1,0],[0,-1,1],[1,-1,1],[0,-1,0],[1,-.5,1]];
   const evaluate=(angle,direction,poses)=>{
    const intervals=[];
    for(const sample of poses){const s=rotate(sample,angle);intervals.push(...contactIntervals(s.movers,s.obstacles,direction,.006));}
    const distance=firstFreeDistance(intervals),offset=direction.clone().multiplyScalar(distance);
    if(distance>.42||!poses.every(s=>reachable(group,s,offset)))return null;
    if(poses.some(s=>{
     if(!s.support)return false;
     const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1).applyQuaternion(rootRotation),angle);
     const point=s.support.point.clone().sub(s.hand).applyQuaternion(turn).add(s.hand).add(offset);
     const local=point.clone().sub(s.head).applyQuaternion(rootRotation.clone().invert());
     return point.distanceTo(s.support.shoulder)>s.support.length-.0002||local.y>-.12;
    }))return null;
    // Rotating a long tool out beside the head costs less than projecting it
    // across the face. The selected pose stays fixed throughout the cycle.
    const forward=Math.max(0,direction.clone().transformDirection(root.matrixWorld.clone().invert()).z);
    return {angle,direction,distance,cost:distance*(1+forward*1.5)+Math.abs(angle)*(pose.weaponFit?.65:.12)};
   };
   const angles=[0,-12,-24,-36,12,24,36];
   for(const degrees of angles)for(const xyz of directions){
    const direction=new THREE.Vector3(group.sign*xyz[0],xyz[1],xyz[2]).normalize().transformDirection(root.matrixWorld);
    const candidate=evaluate(THREE.MathUtils.degToRad(degrees*group.sign),direction,[samples[j][0]]);if(candidate)candidates.push(candidate);
   }
   candidates.sort((a,b)=>a.cost-b.cost);
   // Retain the reviewed direction whenever a reachable translation clears
   // the entire cycle. Rest costs are lower bounds for the complete fit, so
   // only cheaper angular alternatives need the more expensive cycle check.
   const fitted=candidates.filter(c=>c.angle===0).map(c=>evaluate(c.angle,c.direction,samples[j])).filter(Boolean).sort((a,b)=>a.cost-b.cost);
   const cutoff=fitted[0]?.cost??Infinity,finalists=[];
   for(const candidate of candidates){
    if(candidate.angle===0||candidate.cost>=cutoff)continue;
    if(finalists.filter(c=>c.angle===candidate.angle).length>=2)continue;
    finalists.push(candidate);if(finalists.length===10)break;
   }
   fitted.push(...finalists.map(c=>evaluate(c.angle,c.direction,samples[j])).filter(Boolean));fitted.sort((a,b)=>a.cost-b.cost);
   const chosen=fitted[0];
   if(chosen){group.direction.copy(chosen.direction).transformDirection(root.matrixWorld.clone().invert());group.distance=chosen.distance;group.angle=chosen.angle;}
  });
 }
 function resolve(){
  root.updateMatrixWorld(true);
  for(const group of groups){
   const hand=names[group.bone];
   const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1).transformDirection(root.matrixWorld),group.angle);
   const orientation=hand.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
   hand.quaternion.copy(hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(orientation);root.updateMatrixWorld(true);
   const sample=snapshot(group),direction=group.direction.clone().transformDirection(root.matrixWorld);
   group.contacts=overlaps(sample.movers,sample.obstacles);
   const distance=firstFreeDistance(contactIntervals(sample.movers,sample.obstacles,direction),group.distance);
   if(distance<1e-8){group.correction=0;group.unresolved=[];continue;}
   const target=sample.hand.clone().addScaledVector(direction,distance);
   const pole=armBendPole(group.side,root.worldToLocal(target.clone())).applyMatrix4(root.matrixWorld);
   const solution=solveLimb(sample.shoulder,target,restLocal[group.side+'Forearm'].length(),restLocal[group.bone].length(),pole);
   aim(group.side+'Arm',group.side+'Forearm',solution.joint);aim(group.side+'Forearm',group.bone,solution.end);
   hand.quaternion.copy(hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(orientation);
   root.updateMatrixWorld(true);group.correction=distance;
   group.unresolved=overlaps(worldShapes(group.shapes),worldShapes(obstacles));
  }
 }
 return {fit,resolve,state:()=>({enabled:true,parts:groups.map(g=>({id:g.attachment.userData.itemId,distance:g.correction,fitDistance:g.distance,angle:g.angle,direction:g.direction.toArray(),contacts:g.contacts,unresolved:g.unresolved}))})};
}
