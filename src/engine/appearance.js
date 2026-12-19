import * as THREE from 'three';
import {bodyJoints,sourceArmJoints} from './body.js';
import {detachedSleeveRegions,sleeveTorsoClearance} from './garment-regions.js';
import {applySourceAppearance,applyCowlCloth,applyClothBands,projectClothUV} from './source-appearance.js';

// These prints deliberately remain labeled interpretations in the trait ledger.
// Their source observations and original crops are retained in the Space.
export function clothTexture(pattern,color,options={}){
 if(!pattern||pattern==='solid'||pattern==='cowl'||typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const c=canvas.getContext('2d'),base=new THREE.Color(color||'#888776'),light=base.getHSL({}).l<.045?'#cccbb5':'#'+base.getHexString(),dark='#292e2b';
 const hex=v=>'#'+v.getHexString();c.fillStyle=hex(base);c.fillRect(0,0,512,512);
 let seed=187;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 if(pattern==='camouflage'){
  for(let i=0;i<130;i++){c.fillStyle=[dark,'#a899a3',light][i%3];const x=random()*512,y=random()*512,w=12+random()*70,h=12+random()*80;c.fillRect(x,y,w,h);}
 }else if(['checkered','cap-flag'].includes(pattern)){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.fillStyle=light;
  for(let y=0;y<512;y+=64)for(let x=0;x<512;x+=64){c.beginPath();c.moveTo(x,y);c.lineTo(x+64,y+(pattern==='checkered'?32:64));c.lineTo(x+(pattern==='checkered'?32:0),y+64);c.closePath();c.fill();}
 }else if(pattern==='cowl'){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.fillStyle=hex(base);for(const x of[128,384])for(const y of[128,384]){c.beginPath();c.arc(x,y,108,0,Math.PI*2);c.fill();}
 }else if(pattern==='chords'){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.strokeStyle=light;c.lineWidth=46;
  for(let y=65;y<512;y+=140){c.beginPath();c.moveTo(0,y);c.bezierCurveTo(150,y+28,340,y-26,512,y);c.stroke();}
 }else if(pattern==='foss'){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.strokeStyle=light;c.lineWidth=30;
  const span=options.patternSpan||1,half=256*span,tip=span<.5?38:88;c.save();c.beginPath();c.rect(256-half,0,half*2,512);c.clip();
  for(let y=-128;y<620;y+=64){c.beginPath();c.moveTo(256-half-16,y);c.lineTo(256,y+tip);c.lineTo(256+half+16,y);c.stroke();}c.restore();
 }else if(['arvis-edition','rust','ricochet','strapt'].includes(pattern)){
  c.strokeStyle=pattern==='arvis-edition'?'#8a8d7c':dark;c.lineWidth=pattern==='ricochet'?12:pattern==='rust'?5:7;
  const step=pattern==='ricochet'?190:pattern==='rust'?64:128;
  for(let n=0;n<=512;n+=step){c.beginPath();c.moveTo(n,0);c.lineTo(n,512);c.stroke();if(pattern!=='strapt'){c.beginPath();c.moveTo(0,n);c.lineTo(512,n);c.stroke();}}
  if(pattern==='arvis-edition'){c.lineWidth=3;for(let n=-512;n<1024;n+=128){c.beginPath();c.moveTo(n,0);c.lineTo(n+512,512);c.stroke();}}
 }else if(pattern==='grasslands'){
  c.strokeStyle='#b7a6bb';c.lineWidth=2;for(let y=0;y<512;y+=72)for(let x=0;x<512;x+=72){c.beginPath();c.moveTo(x,y+72);c.lineTo(x+36,y);c.lineTo(x+72,y+72);c.moveTo(x+5,y);c.lineTo(x+68,y+68);c.stroke();}
 }else if(pattern==='scripture'){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.fillStyle=light;
  for(let y=0;y<512;y+=128){c.fillRect(0,y+12,512,86);c.strokeStyle=dark;c.lineWidth=3;for(let x=18;x<500;x+=82){c.beginPath();c.moveTo(x,y+36);c.lineTo(x+24,y+36);c.lineTo(x+24,y+65);c.lineTo(x+45,y+65);c.stroke();}}
 }else if(pattern==='sacred-passage'){
  c.fillStyle=dark;c.fillRect(0,0,512,512);c.strokeStyle=light;c.lineWidth=pattern==='sacred-passage'?8:3;
  for(let y=12;y<512;y+=64)for(let x=12;x<512;x+=64){c.beginPath();c.moveTo(x,y+35);c.lineTo(x+30,y+35);c.lineTo(x+30,y+6);c.lineTo(x+10,y+6);c.lineTo(x+10,y+48);c.lineTo(x+43,y+48);c.stroke();}
 }
 const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(pattern==='foss'?1:2,pattern==='foss'?1:2);t.anisotropy=4;return t;
}

export function applyAppearance(model,item,effects,appearance={},frameScale=[1,1,1]){
 const source=appearance.suitAppearance||{},color=source.color?{color:source.color}:effects.find(e=>e.trait==='suitcolor'),pattern=source.pattern?{pattern:source.pattern}:effects.find(e=>e.trait==='suitpattern'),mechColor=effects.find(e=>e.trait==='mechsuitcolor');
 // NFT variants already distinguish canvas, ivory, steel and faction accents.
 // Their authored palette must survive a second metadata pass.
 const suit=item.category==='suits'&&item.sourceType!=='nft',texture=suit?clothTexture(pattern?.pattern,source.patternColor||color?.color,source):null;
 model.traverse(o=>{
  if(!o.isMesh)return;
  for(const mat of(Array.isArray(o.material)?o.material:[o.material])){
   if(suit&&mat.color&&(source.materialNames?.includes(mat.name)||(mat.metalness<.4&&/cloth|fabric|canvas|quilt|suit/i.test(mat.name)&&!(/dark|rubber|leather|bone|metal|webbing/i.test(mat.name))))){
    if(source.sleeveBands){applyClothBands(o,model,source,frameScale);}
    else if(pattern?.pattern==='cowl'&&color){applyCowlCloth(o,model,color.color,frameScale);}
    else if(texture&&(!source.patternMaterialNames||source.patternMaterialNames.includes(mat.name))){projectClothUV(o,model,pattern.pattern,frameScale);mat.map?.dispose();mat.map=texture;mat.color.set('#ffffff');mat.needsUpdate=true;}
    else {if(color)mat.color.set(color.color);if(pattern?.pattern==='solid'&&mat.map){mat.map.dispose();mat.map=null;mat.needsUpdate=true;}}
   }
   if(item.category==='nft-mechs'&&mechColor&&/mech.paint/i.test(mat.name))mat.color?.set(mechColor.color);
  }
 });
 applySourceAppearance(model,item,appearance);
}

export function poseSuitArm(model,pose={},profile={},{fitHem=false,hemEase=.24,hemWidthEase=0,hemRoom=0}={}){
 const scale=Array.isArray(profile.scale)?profile.scale:[profile.scale||1,profile.scale||1,profile.scale||1];
 const placement=new THREE.Matrix4().compose(new THREE.Vector3(...(profile.position||[0,1.1,0])),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(profile.rotation||[0,0,0]).map(THREE.MathUtils.degToRad))),new THREE.Vector3(...scale));
 model.updateMatrixWorld(true);
 const regions=detachedSleeveRegions(model,placement),clearSleeve=sleeveTorsoClearance(model,placement,regions);
 const distance=(v,a,b)=>{const axis=b.clone().sub(a),t=THREE.MathUtils.clamp(v.clone().sub(a).dot(axis)/axis.lengthSq(),0,1);return v.distanceTo(a.clone().addScaledVector(axis,t));};
 const deform=(v,a,b,ta,tb)=>{
  const from=b.clone().sub(a),to=tb.clone().sub(ta),local=v.clone().sub(a),axis=from.clone().normalize(),along=local.dot(axis);
  local.addScaledVector(axis,along*(to.length()/from.length()-1));local.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axis,to.normalize()));return local.add(ta);
 };
 model.traverse(mesh=>{if(!mesh.isMesh)return;
  const transform=placement.clone().multiply(mesh.matrixWorld),inverse=transform.clone().invert();
  mesh.geometry=mesh.geometry.clone();const vertices=mesh.geometry.attributes.position,sleeveWeights=new Float32Array(vertices.count),sleeveSides=new Float32Array(vertices.count),sleeveAlong=new Float32Array(vertices.count);
  const rigidArmor=pose.rigidShoulderArmor&&[mesh.material].flat().some(material=>/^(Steel|Dark steel|Pale edge|V5 dark shoulder steel|V5 recessed trim|V5 source outer armor|V5 armor face|V5 armor edge|V5 warm plate binding|V5 pale service fitting)$/.test(material?.name||''));
  for(let i=0;i<vertices.count;i++){
   const v=new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(transform),side=v.x>=0?'left':'right',sign=v.x>=0?1:-1;
   sleeveSides[i]=sign;
   const shoulder=new THREE.Vector3(...sourceArmJoints.shoulder(sign)),elbow=new THREE.Vector3(...sourceArmJoints.elbow(sign)),wrist=new THREE.Vector3(...sourceArmJoints.hand(sign));
   const upperT=(shoulder.y-v.y)/(shoulder.y-elbow.y),lowerT=(elbow.y-v.y)/(elbow.y-wrist.y);
   sleeveAlong[i]=v.y>=elbow.y?upperT:1+lowerT;
   const targetElbow=new THREE.Vector3(...(pose[side+'Elbow']||bodyJoints.elbow(sign))),targetWrist=new THREE.Vector3(...(pose[side+'Hand']||bodyJoints.hand(sign)));
   const region=regions.get(mesh)?.[i],detached=region===1||region===-1;
   const shoulderPlate=region!==0&&rigidArmor&&v.x*sign>.21&&v.y>.90;
   const isSleeve=region===0?false:detached||!(v.y<.62||v.y>1.57||(v.x*sign<.25&&!shoulderPlate)||Math.min(distance(v,shoulder,elbow),distance(v,elbow,wrist))>.20&&!shoulderPlate);
   const shoulderBlend=THREE.MathUtils.smoothstep(v.x*sign,.25,.34);
   sleeveWeights[i]=isSleeve?(shoulderPlate?1:detached?THREE.MathUtils.smoothstep(sleeveAlong[i],-.08,.35):shoulderBlend):0;
   // Give the fitted tunic a little fixed ease below the waist. It keeps this
   // shape throughout the walk; separate thighs never pull its hem apart.
   if(fitHem){
    const ease=(1-sleeveWeights[i])*(1-THREE.MathUtils.smoothstep(Math.abs(v.x),.23,.32))*(1-THREE.MathUtils.smoothstep(v.y,.78,1.08));
    // A few millimetres of fixed room let the hem sway without spending the
    // leg-clearance margin. This fitting ease never pulses with the walk.
    const room=1+hemRoom*ease;v.z*=(1+hemEase*ease)*room;v.x*=(1+hemWidthEase*ease)*room;
   }
   if(!isSleeve){v.applyMatrix4(inverse);vertices.setXYZ(i,v.x,v.y,v.z);continue;}
   const upper=deform(v,shoulder,elbow,shoulder,targetElbow),lower=deform(v,elbow,wrist,targetElbow,targetWrist);
   lower.lerp(upper,THREE.MathUtils.smoothstep(v.y,1.00,1.18));
   const rigid=shoulderPlate?v.clone().sub(shoulder).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(elbow.clone().sub(shoulder).normalize(),targetElbow.clone().sub(shoulder).normalize())).add(shoulder):null;
   v.lerp(rigid||lower,sleeveWeights[i]);
   if(detached&&!shoulderPlate)clearSleeve(v,sign,sleeveAlong[i]);
   v.applyMatrix4(inverse);vertices.setXYZ(i,v.x,v.y,v.z);
  }
  // Preserve the authored torso/sleeve distinction after raising the arms.
  // A hem beside a wrist must never acquire that wrist's motion weights.
  mesh.geometry.setAttribute('garmentSleeve',new THREE.Float32BufferAttribute(sleeveWeights,1));
  // A supporting sleeve can cross the chest. Its skeleton side follows the
  // source garment, rather than the sign of its already-posed vertex.
  mesh.geometry.setAttribute('garmentSide',new THREE.Float32BufferAttribute(sleeveSides,1));
  mesh.geometry.setAttribute('garmentArmT',new THREE.Float32BufferAttribute(sleeveAlong,1));
  vertices.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
 });
}

// Gesture assets contain authored fingers for both hands in the fitting pose.
// Move each complete hand rigidly to its raised wrist before binding it.
export function poseHandGesture(model,pose,profile){
 const frame=new THREE.Matrix4().compose(new THREE.Vector3(...profile.position),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...profile.rotation.map(THREE.MathUtils.degToRad))),new THREE.Vector3(...profile.scale));
 model.updateMatrixWorld(true);
 model.traverse(mesh=>{if(!mesh.isMesh)return;
  const transform=frame.clone().multiply(mesh.matrixWorld),inverse=transform.clone().invert();
  mesh.geometry=mesh.geometry.clone();const points=mesh.geometry.attributes.position;
  for(let i=0;i<points.count;i++){
   const point=new THREE.Vector3().fromBufferAttribute(points,i).applyMatrix4(transform),side=point.x>=0?'left':'right',sign=point.x>=0?1:-1;
   if(!pose[side+'Hand'])continue;
   point.sub(new THREE.Vector3(...sourceArmJoints.hand(sign))).add(new THREE.Vector3(...pose[side+'Hand'])).applyMatrix4(inverse);
   points.setXYZ(i,point.x,point.y,point.z);
  }
  points.needsUpdate=true;mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
 });
}
