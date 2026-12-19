import * as THREE from 'three';
import {createSourceHarness} from './source-appearance.js';

export const bodyJoints={
 shoulder:side=>[side*.18,1.43,0],elbow:side=>[side*.29,1.115,.015],hand:side=>[side*.34,.825,.045],
 hip:side=>[side*.105,.98,0],knee:side=>[side*.115,.55,.015],ankle:side=>[side*.12,.12,0]
};
export const sourceArmJoints={shoulder:side=>[side*.18,1.43,0],elbow:side=>[side*.38,1.06,.01],hand:side=>[side*.49,.69,.035]};

// The garment supplies the visible surface over covered anatomy. Keeping a
// second, independently deformed body surface there causes shoulder clipping.
const sleeveStyles={'nft-suits/tank':'none','nft-suits/swillsuit':'short'};
export function bodyCoverage(items){
 const suits=items.filter(item=>item.category==='suits');
 const styles=suits.map(item=>item.composition?.body_coverage?.sleeves||sleeveStyles[item.id]||'full');
 return {torso:suits.length>0,sleeves:styles.includes('full')?'full':styles.includes('short')?'short':'none'};
}

export function createBody({hideHead=false,hideNeck=false,hideHands=false,hideTorso=false,hideArms=false,coverage={torso:false,sleeves:'none'},harness=null,armColor=null,skinColor=null,pose=null}={}){
 const group=new THREE.Group();group.name='Articulated 1.8 metre fitting body';group.userData.motionBody=true;
 group.userData.bodyCoverage={...coverage};
 const cloth=new THREE.MeshStandardMaterial({color:0x4b5750,roughness:.95});
 const skin=new THREE.MeshStandardMaterial({color:skinColor||0xa2aa9d,roughness:.85});
 const boot=new THREE.MeshStandardMaterial({color:0x252f29,roughness:.8});
 const seam=new THREE.MeshStandardMaterial({color:0x303a34,roughness:.9});
 const armMaterial=armColor?new THREE.MeshStandardMaterial({color:armColor,roughness:.9}):cloth;
 function part(name,geometry,position,scale,material,bone){
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.set(...position);
  if(scale)mesh.scale.set(...scale);if(bone)mesh.userData.motionBone=bone;group.add(mesh);return mesh;
 }
 const ball=(name,p,r,material,bone,scale=[1,1,1])=>part(name,new THREE.SphereGeometry(r,16,12),p,scale,material,bone);
 function segment(name,a,b,topRadius,bottomRadius,material,bone){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),length=start.distanceTo(end);
  const mesh=part(name,new THREE.CylinderGeometry(topRadius,bottomRadius,length,16,3),start.clone().add(end).multiplyScalar(.5).toArray(),null,material,bone);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),start.sub(end).normalize());return mesh;
 }
 if(!hideHead)part('Head',new THREE.SphereGeometry(1,20,16),[0,1.66,0],[.09,.123,.09],skin,'head');
 if(!hideNeck)part('Neck',new THREE.CylinderGeometry(.055,.064,.10,16),[0,1.51,0],null,skin,'neck');
 if(!hideTorso&&!coverage.torso)part('Torso',new THREE.SphereGeometry(1,24,18),[0,1.265,0],[.185,.255,.11],cloth,'chest');
 part('Pelvis',new THREE.SphereGeometry(1,20,14),[0,.98,0],[.16,.13,.105],cloth,'pelvis');
 for(const [side,sign] of [['left',1],['right',-1]]){
  const hip=bodyJoints.hip(sign),knee=bodyJoints.knee(sign),ankle=bodyJoints.ankle(sign);
  segment(side+' thigh',hip,knee,.074,.057,cloth,side+'Thigh');
  ball(side+' knee',knee,.057,seam,side+'Shin');
  // A small forward kneecap makes the bend readable without bulky ball joints.
  ball(side+' kneecap',[knee[0],knee[1],knee[2]+.035],.043,cloth,side+'Shin',[1,1.1,.55]);
  segment(side+' calf',knee,ankle,.053,.036,cloth,side+'Shin');
  ball(side+' ankle',ankle,.037,seam,side+'Foot');
  part(side+' boot',new THREE.SphereGeometry(1,20,14),[sign*.12,.075,.055],[.067,.075,.14],boot,side+'Foot').userData.footSupport=side;
  const shoulder=bodyJoints.shoulder(sign),elbow=pose?.[side+'Elbow']||bodyJoints.elbow(sign),hand=pose?.[side+'Hand']||bodyJoints.hand(sign);
  if(!hideArms){
   if(coverage.sleeves==='none'){
    ball(side+' shoulder',shoulder,.062,armMaterial,side+'Arm');
    segment(side+' upper arm',shoulder,elbow,.057,.043,armMaterial,side+'Arm');
   }
   if(coverage.sleeves!=='full'){
    ball(side+' elbow',elbow,.044,seam,side+'Forearm');
    segment(side+' forearm',elbow,hand,.043,.030,armMaterial,side+'Forearm');
   }else{
    // Authored cuffs finish above the fitting wrist. A narrow underlayer
    // bridges that opening without restoring the bulky covered forearm.
    const cuff=new THREE.Vector3(...hand).lerp(new THREE.Vector3(...elbow),.48);
    segment(side+' cuff underlayer',cuff.toArray(),hand,.032,.030,armMaterial,side+'Forearm');
   }
  }
  if(!hideHands){
   const glove=pose?.gloveColor?new THREE.MeshStandardMaterial({color:pose.gloveColor,roughness:.9}):skin;
   const knuckles=pose?.gloveKnuckleColor?new THREE.MeshStandardMaterial({color:pose.gloveKnuckleColor,roughness:.9}):glove;
   const gripping=pose?.grip===('closed-'+side)||pose?.grip==='closed-both',size=gripping?Math.max(.5,Math.min(2,pose.gloveScale||1)):1;
   ball(side+' wrist',hand,.030,glove,side+'Hand');
   const palm=part(side+' palm',new THREE.SphereGeometry(1,16,12),hand,
    gripping?[.036*size,.043*size,.028*size]:[.037,.053,.026],glove,side+'Hand');
   if(!gripping)palm.position.y-=.015;
   for(let finger=0;finger<4;finger++){
    const p=[hand[0]+(-.023+finger*.015)*size,hand[1]+(gripping?.020:-.046)*size,hand[2]+(gripping?.023:.003)*size];
    part(side+' finger '+finger,new THREE.SphereGeometry(1,10,8),p,gripping?[.010*size,.024*size,.017*size]:[.008,.024,.012],knuckles,side+'Hand');
   }
   const thumb=part(side+' thumb',new THREE.SphereGeometry(1,12,10),[hand[0]-sign*.033*size,hand[1]-.004*size,hand[2]+.022*size],[.013*size,.027*size,.014*size],glove,side+'Hand');thumb.rotation.z=-sign*.38;
  }
 }
 if(harness)group.add(createSourceHarness(harness));
 if(!hideHead)part('Nose',new THREE.SphereGeometry(1,12,10),[0,1.665,.09],[.018,.025,.019],skin,'head');
 return group;
}
