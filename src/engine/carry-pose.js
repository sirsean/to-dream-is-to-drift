import * as THREE from 'three';
import {bodyJoints} from './body.js';
import {solveLimb,armBendPole} from './limb-kinematics.js';
import {weaponFit} from './weapon-fits.js';

const radians=values=>values.map(THREE.MathUtils.degToRad);
const rotation=values=>new THREE.Quaternion().setFromEuler(new THREE.Euler(...radians(values)));
const scale=p=>new THREE.Vector3(...(Array.isArray(p.scale)?p.scale:[p.scale||1,p.scale||1,p.scale||1]));
const matrix=p=>new THREE.Matrix4().compose(new THREE.Vector3(...p.position),rotation(p.rotation||[0,0,0]),scale(p));
const twoHanded=new Set(['tools-weapons/nft-tone-sceptre','tools-weapons/nft-ultrarange-sniper']);

function elbow(side,hand){
 const sign=side==='left'?1:-1,shoulder=new THREE.Vector3(...bodyJoints.shoulder(sign));
 const sourceElbow=new THREE.Vector3(...bodyJoints.elbow(sign)),sourceHand=new THREE.Vector3(...bodyJoints.hand(sign));
 return solveLimb(shoulder,new THREE.Vector3(...hand),shoulder.distanceTo(sourceElbow),sourceElbow.distanceTo(sourceHand),
  armBendPole(side,new THREE.Vector3(...hand))).joint.toArray();
}

// Snap the secondary grip to the actual weapon surface. A bounds corner can
// lie in empty space, especially under open frames and asymmetric stocks.
function surfaceGrip(model,guess){
 let closest=guess.clone(),distance=Infinity;
 const triangle=new THREE.Triangle(),point=new THREE.Vector3();
 model.traverseVisible(mesh=>{
  if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count||p.count);i+=3){
   for(const [j,vertex]of [triangle.a,triangle.b,triangle.c].entries())vertex.fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld);
   triangle.closestPointToPoint(guess,point);const squared=point.distanceToSquared(guess);
   if(squared<distance){distance=squared;closest.copy(point);}
  }
 });return closest;
}

// Authored launcher/gesture poses retain their reviewed composition. Other
// weapons use their artwork fit and actual source grip, with hosted details
// inheriting the entire correction in scale, orientation and position.
export function applyCarryPose(spec,loaded,appearance={},rigidOnly=false){
 const pose={...(appearance.pose||{})};
 if(rigidOnly||pose.leftHand||pose.rightHand)return pose;
 if(spec.some(entry=>entry.x.composition?.is_hand_gesture)){
  pose.carryStyle='gesture';pose.holdingSides=['left','right'];
  for(const [side,sign]of [['left',1],['right',-1]]){pose[side+'Hand']=[sign*.36,1.42,.14];pose[side+'Elbow']=elbow(side,pose[side+'Hand']);}
  return pose;
 }
 const index=spec.findIndex(s=>s.x.category==='tools-weapons'&&s.p.anchorTarget&&
  !appearance.attachments?.[s.x.id]&&!s.p.fullBodyOverride);
 if(index<0)return pose;
 const held=spec[index],profile=held.p,model=loaded[index].value.scene;
 model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 const fit=weaponFit(held.x.id,bounds);
 if(fit?.style==='authored')return pose;
 const style=fit?.style||(twoHanded.has(held.x.id)?'two-handed':held.x.id==='tools-weapons/the-nozzle'||size.y>size.x*1.15?'upright':'shoulder');
 const primary=style==='two-handed'?'right':'left';
 const hand=fit?.hand|| (style==='two-handed'?[-.25,1.02,.24]:style==='upright'?[.43,1.34,.22]:[.40,1.37,.18]);
 const angles=fit?.rotation||(style==='two-handed'?[0,8,25]:style==='upright'?(held.x.id==='tools-weapons/the-nozzle'?[-4,3,-114]:[-8,0,-15]):[-4,-17,-27]);
 const before=matrix(profile),center=new THREE.Vector3(...(profile.center||[0,0,0]));
 const grip=profile.grip_anchor_gltf||profile.anchor||new THREE.Vector3(...profile.anchorTarget).applyMatrix4(before.clone().invert()).add(center).toArray();
 const fitted=fit?{...profile,scale:[fit.scale,fit.scale,fit.scale]}:profile;
 const offset=new THREE.Vector3(...grip).sub(center).multiply(scale(fitted)).applyQuaternion(rotation(angles));
 held.p={...fitted,position:new THREE.Vector3(...hand).sub(offset).toArray(),rotation:angles,
  anchorTarget:hand,motionBone:primary+'Hand',motionGrip:new THREE.Vector3(...grip).sub(center).toArray()};
 pose.weaponFit=fit?{id:held.x.id,style,axis:fit.axis,length:fit.length,scale:fit.scale}:null;
 pose.carryStyle=style;pose.holdingSides=[primary];pose.grip='closed-'+primary;
 pose.rigidShoulderArmor=true;pose.gloveColor||=appearance.armColor||'#62695b';
 pose[primary+'Hand']=hand;pose[primary+'Elbow']=elbow(primary,hand);
 if(style==='two-handed'){
  const supportGuess=fit?new THREE.Vector3(.30,1.28,.27).applyMatrix4(matrix(held.p).invert()).add(center):new THREE.Vector3(bounds.max.x-.12,bounds.min.y+.11,bounds.max.z*.6);
  const support=surfaceGrip(model,supportGuess);
  const target=support.clone().sub(center).applyMatrix4(matrix(held.p));
  pose.leftHand=target.toArray();pose.leftElbow=elbow('left',pose.leftHand);
  pose.holdingSides=['right','left'];pose.grip='closed-both';
  pose.supportGrip={side:'left',hostId:held.x.id,localPoint:support.sub(center).toArray()};
 }
 // Inscriptions and ornaments hosted on the weapon inherit its complete move.
 const delta=matrix(held.p).multiply(before.invert()),moved=new Set([held.x.id]);
 for(let pass=0;pass<spec.length;pass++){
  let changed=false;
  for(const entry of spec){
   if(entry===held||moved.has(entry.x.id))continue;
   if(!moved.has(entry.motionHost||entry.p.host_asset_id))continue;
   const transformed=delta.clone().multiply(matrix(entry.p)),position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),s=new THREE.Vector3();
   transformed.decompose(position,quaternion,s);
   entry.p={...entry.p,position:position.toArray(),rotation:new THREE.Euler().setFromQuaternion(quaternion).toArray().slice(0,3).map(THREE.MathUtils.radToDeg),scale:s.toArray()};
   if(entry.p.anchorTarget)entry.p.anchorTarget=new THREE.Vector3(...entry.p.anchorTarget).applyMatrix4(delta).toArray();
   moved.add(entry.x.id);changed=true;
  }
  if(!changed)break;
 }
 return pose;
}
