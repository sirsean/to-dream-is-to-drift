import * as THREE from 'three';
import {bodyJoints} from './body.js';
import {solveLimb,walkFoot,armBendPole} from './limb-kinematics.js';
import {suitGait} from './suit-gaits.js';
import {createCarryContacts} from './carry-contacts.js';

export const motionDuration=mode=>mode==='walk'?1.2:4;
const clamp=THREE.MathUtils.clamp,smooth=THREE.MathUtils.smoothstep;
const sides=[['left',1],['right',-1]];

function createRig(root,pose={},rigidOnly=false){
 const bones=[],names={},rest={},restLocal={};
 function bone(name,point,parent){
  const b=new THREE.Bone();b.name='preview:'+name;rest[name]=new THREE.Vector3(...point);
  b.position.copy(rest[name]);if(parent)b.position.sub(rest[parent]);
  (parent?names[parent]:root).add(b);names[name]=b;bones.push(b);restLocal[name]=b.position.clone();return b;
 }
 bone('pelvis',[0,.98,0]);bone('spine',[0,1.16,0],'pelvis');bone('chest',[0,1.36,0],'spine');bone('neck',[0,1.50,0],'chest');bone('head',[0,1.57,0],'neck');
 // A shared cloth joint lets the continuous skirt lag behind the hips. Its
 // influence fades smoothly into the fixed waist, independent of either leg.
 bone('hem',[0,.98,0],'pelvis');
 for(const [side,sign]of sides){
  bone(side+'Arm',bodyJoints.shoulder(sign),'chest');bone(side+'Forearm',pose[side+'Elbow']||bodyJoints.elbow(sign),side+'Arm');bone(side+'Hand',pose[side+'Hand']||bodyJoints.hand(sign),side+'Forearm');
  bone(side+'Thigh',bodyJoints.hip(sign),'pelvis');bone(side+'Shin',bodyJoints.knee(sign),side+'Thigh');bone(side+'Foot',bodyJoints.ankle(sign),side+'Shin');
 }
 root.updateMatrixWorld(true);const skeleton=new THREE.Skeleton(bones);skeleton.calculateInverses();
 const index=Object.fromEntries(bones.map((b,i)=>[b.name.slice(8),i]));
 const diagnostics={skinnedMeshes:0,articulatedParts:0,rigidAttachments:0,rigidOnly,pose:pose.carryStyle||'authored-or-relaxed',weaponFit:pose.weaponFit||null,anchors:{}};
 const pair=(a,b,t)=>t<=0?[[index[a],1]]:t>=1?[[index[b],1]]:[[index[a],1-t],[index[b],t]];
 function torsoWeights(y){
  if(y<1.16)return pair('pelvis','spine',smooth(y,.98,1.16));
  if(y<1.4)return pair('spine','chest',smooth(y,1.18,1.34));
  if(y<1.56)return pair('chest','head',smooth(y,1.45,1.56));
  return[[index.head,1]];
 }
 function weights(v,garment=false,sleeveWeight=0,garmentSide=0,armT){
  const side=(garment&&garmentSide?garmentSide:v.x)>=0?'left':'right',x=Math.abs(v.x),y=v.y;
  const clothWeights=()=>gait.hemMotion&&y<.98?pair('pelvis','hem',1-smooth(y,(gait.hem??.76)+.06,.98)):torsoWeights(y);
  if(garment&&sleeveWeight===0)return clothWeights();
  if(garment||x>.19&&y>.62&&y<1.58){
   const a=rest[side+'Arm'],e=rest[side+'Forearm'],w=rest[side+'Hand'];
   const near=(p,q)=>{const line=q.clone().sub(p),t=clamp(v.clone().sub(p).dot(line)/line.lengthSq(),0,1);return{t,d:v.distanceTo(p.clone().addScaledVector(line,t))};};
   const upper=near(a,e),lower=near(e,w);
   // Use the source sleeve's continuous shoulder/elbow/cuff coordinate. A
   // nearest-segment switch creates a hard weight boundary around the bend.
   const arm=garment&&Number.isFinite(armT)?(armT<1.6?
    pair(side+'Arm',side+'Forearm',smooth(armT,.65,1.35)):
    pair(side+'Forearm',side+'Hand',smooth(armT,1.82,2))):
    upper.d<lower.d?pair(side+'Arm',side+'Forearm',smooth(upper.t,.75,1)):pair(side+'Forearm',side+'Hand',smooth(lower.t,.85,1));
   const blend=garment?sleeveWeight:smooth(x,y>1.22?.20:.17,y>1.22?.30:.245);
   const torso=garment?clothWeights():[[index.chest,1]];
   return [...torso.map(([i,n])=>[i,n*(1-blend)]),...arm.map(([i,n])=>[i,n*blend])].filter(([,n])=>n>0);
  }
  if(y<.9){
   if(y<.22)return[[index[side+'Foot'],1]];
   if(y<.62)return pair(side+'Shin',side+'Thigh',smooth(y,.48,.62));
   return pair(side+'Thigh','pelvis',smooth(y,.80,.90));
  }
  return torsoWeights(y);
 }
 function skin(mesh,handGesture=false,garment=false){
  if(!mesh.isMesh||mesh.isSkinnedMesh)return;
  const geometry=mesh.geometry.clone(),position=geometry.attributes.position,ids=new Uint16Array(position.count*4),values=new Float32Array(position.count*4),v=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);const list=handGesture?[[index[v.x>=0?'leftHand':'rightHand'],1]]:weights(v,garment,geometry.attributes.garmentSleeve?.getX(i)||0,geometry.attributes.garmentSide?.getX(i)||0,geometry.attributes.garmentArmT?.getX(i));
   for(let j=0;j<list.length;j++){ids[i*4+j]=list[j][0];values[i*4+j]=list[j][1];}
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(values,4));
  const skinned=new THREE.SkinnedMesh(geometry,mesh.material);skinned.name=mesh.name;skinned.position.copy(mesh.position);skinned.quaternion.copy(mesh.quaternion);skinned.scale.copy(mesh.scale);skinned.userData={...mesh.userData};skinned.visible=mesh.visible;skinned.renderOrder=mesh.renderOrder;
  skinned.frustumCulled=false;mesh.parent.add(skinned);skinned.updateMatrixWorld(true);skinned.bind(skeleton,mesh.matrixWorld.clone());mesh.removeFromParent();diagnostics.skinnedMeshes++;
 }
 const attachments=root.children.filter(x=>x.userData.itemId),byId=new Map(attachments.map(x=>[x.userData.itemId,x])),anchors=new Map();
 // Fit a walking profile to the continuous tunic. Early heel lift folds the
 // lower leg behind the body, keeping the thigh inside the fitted garment.
 let hem=Infinity;
 const rootInverse=root.matrixWorld.clone().invert();
 for(const attachment of attachments.filter(a=>a.userData.motion?.category==='suits'))attachment.traverse(mesh=>{
  if(!mesh.isMesh)return;const position=mesh.geometry.attributes.position,sleeve=mesh.geometry.attributes.garmentSleeve;
  for(let i=0;i<position.count;i++){
   if(sleeve?.getX(i)>0)continue;
   const v=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(rootInverse);
   if(Math.abs(v.x)<.24&&v.y>.5&&v.y<.9)hem=Math.min(hem,v.y);
  }
 });
 const suit=attachments.find(a=>a.userData.motion?.category==='suits');
 const gait=suit?suitGait(suit.userData.itemId,Number.isFinite(hem)?hem:null):
  {hem:null,stride:.19,lift:.135,pitchScale:1,drop:.035,bob:.008,sway:.010,yaw:.035};
 diagnostics.gait=gait;
 function anchor(a,seen=new Set()){
  if(anchors.has(a))return anchors.get(a);if(seen.has(a))return'chest';seen.add(a);
  const m=a.userData.motion||{},host=byId.get(m.hostId);let name;
  if(rigidOnly||m.fullBodyOverride)name='chest';
  else if(host)name=anchor(host,seen);
  else if(m.bone&&names[m.bone])name=m.bone;
  else if(m.handGesture)name='skin';
  else if(m.category==='suits'||m.category==='nft-death-features'||(m.category==='surface-details'&&!host))name='skin';
  else if(m.category==='tools-weapons')name=!m.anchorTarget||m.position[1]>1.25&&m.position[2]<0?'chest':m.anchorTarget[0]>0?'leftHand':'rightHand';
  else if(a.userData.itemId==='nft-weapon-parts/bombshot-remote')name='leftHand';
  else if(['helmets-masks','mouth-machines','nft-headgear-accessories'].includes(m.category)||a.userData.itemId.startsWith('portraits/')||/head|innercap/.test(a.userData.itemId))name='head';
  else name='chest';
  anchors.set(a,name);return name;
 }
 for(const a of attachments)anchor(a);
 function isGarment(a,seen=new Set()){
  if(!a||seen.has(a))return false;seen.add(a);
  return a.userData.motion?.category==='suits'||isGarment(byId.get(a.userData.motion?.hostId),seen);
 }
 for(const a of attachments){const name=anchors.get(a);diagnostics.anchors[a.userData.itemId]=name;if(name==='skin'){const meshes=[];a.traverse(o=>{if(o.isMesh)meshes.push(o);});meshes.forEach(mesh=>skin(mesh,!!a.userData.motion?.handGesture,isGarment(a)));}else{names[name].attach(a);diagnostics.rigidAttachments++;}}
 const support={left:[],right:[]},bodyParts=[];
 for(const body of root.children.filter(o=>o.userData.motionBody)){
  diagnostics.bodyCoverage=body.userData.bodyCoverage;
  const meshes=[];body.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const mesh of meshes){
   bodyParts.push(mesh);
   const name=mesh.userData.motionBone;
   if(name&&names[name]){names[name].attach(mesh);diagnostics.articulatedParts++;}
   else skin(mesh);
   const side=mesh.userData.footSupport;
   if(side){root.updateMatrixWorld(true);const transform=names[side+'Foot'].matrixWorld.clone().invert().multiply(mesh.matrixWorld),p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++)support[side].push(new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(transform));}
  }
 }
 const rootRotation=new THREE.Quaternion(),parentRotation=new THREE.Quaternion();
 function aim(boneName,childName,target){
  const b=names[boneName],origin=b.getWorldPosition(new THREE.Vector3());
  b.parent.getWorldQuaternion(parentRotation).invert();
  const direction=target.clone().sub(origin).normalize().applyQuaternion(parentRotation);
  b.quaternion.setFromUnitVectors(restLocal[childName].clone().normalize(),direction);root.updateMatrixWorld(true);
 }
 function footHeight(side,pitch){
  const points=support[side];if(!points.length)return .12;
  const c=Math.cos(pitch),s=Math.sin(pitch);let minimum=Infinity;
  for(const p of points)minimum=Math.min(minimum,p.y*c-p.z*s);return -minimum;
 }
 const contacts=rigidOnly?null:createCarryContacts({root,names,restLocal,attachments,anchors,bodyParts,aim,pose});
 function apply(mode,time,contact=true){
  for(const [name,b]of Object.entries(names)){b.position.copy(restLocal[name]);b.quaternion.identity();b.scale.set(1,1,1);}
  const cycle=time/motionDuration(mode),phase=cycle*Math.PI*2,s=Math.sin(phase),c=Math.cos(phase);
  if(mode!=='still'){
   names.chest.rotation.set(.009*s,.015*s,.008*c);names.spine.rotation.x=.008*s;
   names.head.rotation.set(.018*Math.sin(phase+.4),.045*s,.009*c);names.pelvis.position.y+=.0025*s;
  }
  if(!rigidOnly){
   for(const [side,sign]of sides){
    const held=pose.holdingSides?pose.holdingSides.includes(side):!!pose[side+'Hand'];
    if(!held){names[side+'Arm'].rotation.z=sign*.20;names[side+'Forearm'].rotation.x=-.12;}
    if(mode==='walk'){
     const step=Math.cos(phase+(side==='right'?Math.PI:0));
     names[side+'Arm'].rotation.x=(held?.045:.30)*step;
     names[side+'Forearm'].rotation.x=held?.025*step:-.16-.24*(.5+.5*step);
    }
   }
   if(mode==='walk'){
    const bob=gait.natural?-Math.cos(phase*2-Math.PI*.2):Math.cos(phase*2);
    names.pelvis.position.y=restLocal.pelvis.y-gait.drop+gait.bob*bob;
    names.pelvis.position.x+=gait.sway*s;names.pelvis.rotation.set(0,gait.yaw*s,(gait.roll||gait.sway)*s);
    names.chest.rotation.set(.018,-.045*s,-.012*s);names.head.rotation.y=.025*s;
    if(gait.hemMotion){
     const cloth=gait.hemMotion;
     names.hem.rotation.set(-cloth.pitch*Math.sin(phase*2-.7),cloth.twist*Math.sin(phase-1),-cloth.sway*Math.cos(phase-.35));
    }
    root.updateMatrixWorld(true);root.getWorldQuaternion(rootRotation);
    const steps=Object.fromEntries(sides.map(([side])=>[side,walkFoot(cycle+(side==='right'?.5:0),gait)]));
    if(gait.natural){
     // Let the hips settle into each landing without locking the knee or
     // asking the leg to reach beyond its length. Smooth the height limits.
     const inverse=root.matrixWorld.clone().invert();let height=names.pelvis.position.y;
     for(const [side,sign]of sides){
      const step=steps[side],hip=names[side+'Thigh'].getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
      const reach=restLocal[side+'Shin'].length()+restLocal[side+'Foot'].length()-gait.reachMargin;
      const horizontal=(hip.x-sign*.12)**2+(hip.z-step.z)**2;
      const ceiling=footHeight(side,step.pitch)+step.lift+Math.sqrt(Math.max(0,reach**2-horizontal));
      const limit=names.pelvis.position.y+ceiling-hip.y,k=.003;
      const blend=clamp(.5+.5*(limit-height)/k,0,1);
      height=THREE.MathUtils.lerp(limit,height,blend)-k*blend*(1-blend);
     }
     names.pelvis.position.y=height;root.updateMatrixWorld(true);
    }
    for(const [side,sign]of sides){
     const step=steps[side];
     const target=new THREE.Vector3(sign*.12,footHeight(side,step.pitch)+step.lift,step.z).applyMatrix4(root.matrixWorld);
     const hip=names[side+'Thigh'].getWorldPosition(new THREE.Vector3());
     const pole=new THREE.Vector3(sign*.12,.52,.5).applyMatrix4(root.matrixWorld);
     const solution=solveLimb(hip,target,restLocal[side+'Shin'].length(),restLocal[side+'Foot'].length(),pole);
     aim(side+'Thigh',side+'Shin',solution.joint);aim(side+'Shin',side+'Foot',solution.end);
     names[side+'Shin'].getWorldQuaternion(parentRotation).invert();
     names[side+'Foot'].quaternion.copy(parentRotation).multiply(rootRotation).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),step.pitch));
     root.updateMatrixWorld(true);
    }
   }
   root.updateMatrixWorld(true);if(contact)contacts?.resolve();
   if(pose.supportGrip){
    const support=pose.supportGrip,host=byId.get(support.hostId),side=support.side,sign=side==='left'?1:-1;
    if(host){
     root.updateMatrixWorld(true);
     const target=host.localToWorld(new THREE.Vector3(...support.localPoint));
     const shoulder=names[side+'Arm'].getWorldPosition(new THREE.Vector3());
     const pole=armBendPole(side,root.worldToLocal(target.clone())).applyMatrix4(root.matrixWorld);
     const solution=solveLimb(shoulder,target,restLocal[side+'Forearm'].length(),restLocal[side+'Hand'].length(),pole);
     aim(side+'Arm',side+'Forearm',solution.joint);aim(side+'Forearm',side+'Hand',solution.end);
    }
   }
  }
  root.updateMatrixWorld(true);
 }
 function landmarks(){
  const result=Object.fromEntries(['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'].map(k=>[k,names[k].getWorldPosition(new THREE.Vector3()).toArray()]));
  for(const side of ['left','right'])for(const [label,name]of [['Shoulder','Arm'],['Elbow','Forearm'],['Hip','Thigh'],['Knee','Shin']])result[side+label]=names[side+name].getWorldPosition(new THREE.Vector3()).toArray();
  return result;
 }
 function grips(){
  const result={};
  for(const attachment of attachments){const m=attachment.userData.motion;if(!m?.grip||!names[m.bone])continue;
   const point=attachment.localToWorld(new THREE.Vector3(...m.grip)),hand=names[m.bone].getWorldPosition(new THREE.Vector3());
   result[attachment.userData.itemId]={bone:m.bone,error:point.distanceTo(hand),point:point.toArray()};}
  if(pose.supportGrip){const binding=pose.supportGrip,host=byId.get(binding.hostId);if(host){
   const point=host.localToWorld(new THREE.Vector3(...binding.localPoint)),hand=names[binding.side+'Hand'].getWorldPosition(new THREE.Vector3());
   result.support={bone:binding.side+'Hand',error:point.distanceTo(hand),point:point.toArray()};}}
  return result;
 }
 contacts?.fit((mode,time)=>apply(mode,time,false));
 return{apply,diagnostics,getContacts:()=>contacts?.state()||{enabled:false,parts:[]},getLandmarks:landmarks,getGrips:grips,getHem:()=>({enabled:!rigidOnly&&!!gait.hemMotion,rotation:names.hem.rotation.toArray().slice(0,3)})};
}

export function createCharacterMotion(roots,{pose={},rigidOnly=false}={}){
 const rigs=roots.map(root=>createRig(root,pose,rigidOnly));
 const motion={apply:(mode,time)=>rigs.forEach(r=>r.apply(mode,time)),getState:()=>({rigidOnly,rigs:rigs.map(r=>({...r.diagnostics,landmarks:r.getLandmarks(),grips:r.getGrips(),hem:r.getHem(),contacts:r.getContacts()}))})};
 motion.apply('still',0);return motion;
}
