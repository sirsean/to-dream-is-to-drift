import fs from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createBody,bodyCoverage} from '../../src/engine/body.js';
import {poseSuitArm} from '../../src/engine/appearance.js';
import {createCharacterMotion} from '../../src/engine/character-motion.js';
import {suitHemFit} from '../../src/engine/suit-gaits.js';

export const items=JSON.parse(fs.readFileSync(new URL('../../public/data/runtime/collection.json',import.meta.url)));
const profiles=JSON.parse(fs.readFileSync(new URL('../../public/data/runtime/attachment-profiles.json',import.meta.url))).profiles;
export const suits=items.filter(x=>x.category==='suits');
export const carryPose={holdingSides:['left'],leftElbow:[.3899434625607989,1.1734759949438844,-.040855567037459475],leftHand:[.4,1.37,.18]};

// Keep the exact GLB geometry; omit textures so this geometry audit needs no DOM.
export async function geometryGLTF(url){
 const bytes=fs.readFileSync(new URL('../../public'+url,import.meta.url));
 const jsonLength=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+jsonLength).toString());
 json.materials=json.materials?.map(m=>({name:m.name}));delete json.images;delete json.textures;
 const encoded=Buffer.from(JSON.stringify(json)),padded=Buffer.alloc(Math.ceil(encoded.length/4)*4,32);encoded.copy(padded);
 const tail=bytes.subarray(20+jsonLength),rebuilt=Buffer.alloc(20+padded.length+tail.length);
 bytes.copy(rebuilt,0,0,12);rebuilt.writeUInt32LE(rebuilt.length,8);rebuilt.writeUInt32LE(padded.length,12);rebuilt.writeUInt32LE(0x4e4f534a,16);padded.copy(rebuilt,20);tail.copy(rebuilt,20+padded.length);
 return new GLTFLoader().parseAsync(rebuilt.buffer.slice(rebuilt.byteOffset,rebuilt.byteOffset+rebuilt.byteLength),'');
}

export async function geometryScene(url){return (await geometryGLTF(url)).scene;}

// A small triangle BVH keeps full-mesh checks practical across the collection.
export class ClothCollider{
 constructor(triangles){
  this.triangles=triangles;this.hit=new THREE.Vector3();this.boxHit=new THREE.Vector3();
  const build=list=>{
   const box=new THREE.Box3();for(const t of list)for(const v of t)box.expandByPoint(v);
   if(list.length<=12)return {box,triangles:list};
   const extent=box.getSize(new THREE.Vector3()),axis=extent.x>extent.y?(extent.x>extent.z?'x':'z'):(extent.y>extent.z?'y':'z');
   list.sort((a,b)=>a[0][axis]+a[1][axis]+a[2][axis]-b[0][axis]-b[1][axis]-b[2][axis]);const mid=list.length>>1;
   return {box,left:build(list.slice(0,mid)),right:build(list.slice(mid))};
  };
  this.tree=build([...triangles]);
 }
 refit(){
  const update=node=>{
   if(node.triangles){node.box.makeEmpty();for(const t of node.triangles)for(const v of t)node.box.expandByPoint(v);}
   else{update(node.left);update(node.right);node.box.copy(node.left.box).union(node.right.box);}
  };update(this.tree);
 }
 distance(ray,far=Infinity){
  let closest=far;
  const visit=node=>{
   if(!ray.intersectsBox(node.box))return;
   if(node.triangles){for(const t of node.triangles)if(ray.intersectTriangle(...t,false,this.hit)){
    const d=ray.origin.distanceTo(this.hit);if(d>1e-7&&d<closest)closest=d;
   }}else{visit(node.left);visit(node.right);}
  };visit(this.tree);return closest<far?closest:Infinity;
 }
}

export async function suitFixture(item,{pose=carryPose}={}){
 const profile=profiles[item.id],root=new THREE.Group(),suit=new THREE.Group(),model=await geometryScene(item.models[0]);
 model.position.set(...profile.center.map(n=>-n));poseSuitArm(model,pose,profile,{fitHem:true,...suitHemFit(item.id)});
 suit.userData.itemId=item.id;suit.userData.motion={category:'suits',position:profile.position};
 suit.position.set(...profile.position);suit.rotation.set(...profile.rotation.map(THREE.MathUtils.degToRad));suit.scale.set(...profile.scale);suit.add(model);root.add(suit);
 root.add(createBody({coverage:bodyCoverage([item]),pose}));root.updateMatrixWorld(true);
 const motion=createCharacterMotion([root],{pose}),pelvis=root.getObjectByName('preview:pelvis'),legs=[],boots=[],cloth=[];
 root.traverse(o=>{if(o.isMesh&&(/ (thigh|knee|kneecap|calf)$/.test(o.name)||o.name==='Pelvis'))legs.push(o);if(o.userData.footSupport)boots.push(o);});
 const triangles=[],vertices=[],clothEdges=[];let hem=Infinity;
 suit.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;cloth.push(mesh);
  const p=mesh.geometry.attributes.position,indices=mesh.geometry.index,sleeve=mesh.geometry.attributes.garmentSleeve,cache=new Map(),edgeIds=new Set();
  const vertex=id=>{
   if(!cache.has(id)){
    const point=mesh.getVertexPosition(id,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld),entry={mesh,index:id,point,rest:point.clone()};cache.set(id,entry);vertices.push(entry);
   }return cache.get(id);
  };
  for(let i=0;i<(indices?.count||p.count);i+=3){
   const ids=[0,1,2].map(j=>indices?indices.getX(i+j):i+j);
   if(ids.some(id=>sleeve?.getX(id)>0))continue;
   const points=ids.map(id=>mesh.getVertexPosition(id,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
   if(points.every(v=>v.y>1.12))continue;
   const entries=ids.map(vertex);triangles.push(entries.map(v=>v.point));
   for(const v of points)if(Math.abs(v.x)<.24&&v.y>.25)hem=Math.min(hem,v.y);
   for(let j=0;j<3;j++){
    const key=[ids[j],ids[(j+1)%3]].sort((a,b)=>a-b).join(',');if(edgeIds.has(key))continue;edgeIds.add(key);
    const a=entries[j],b=entries[(j+1)%3],length=a.point.distanceTo(b.point);
    if(length>1e-5&&Math.max(a.rest.y,b.rest.y)<.98)clothEdges.push({a:a.point,b:b.point,length,rimY:Math.max(a.rest.y,b.rest.y)});
   }
  }
 });
 const collider=new ClothCollider(triangles);
 return {item,root,suit,motion,pelvis,legs,boots,cloth,collider,hem,vertices,clothEdges};
}

function surface(mesh){
 const p=mesh.geometry.attributes.position,indices=mesh.geometry.index,samples=new Map(),edges=new Map();
 const key=v=>v.toArray().map(n=>n.toFixed(7)).join(',');
 const add=v=>samples.set(key(v),v);
 for(let i=0;i<(indices?.count||p.count);i+=3){
  const v=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,indices?indices.getX(i+j):i+j));
  for(let j=0;j<3;j++){add(v[j]);add(v[j].clone().add(v[(j+1)%3]).multiplyScalar(.5));const a=key(v[j]),b=key(v[(j+1)%3]);edges.set([a,b].sort().join('|'),[v[j],v[(j+1)%3]]);}
  add(v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1/3));
 }
 return {samples:[...samples.values()],edges:[...edges.values()]};
}

export function auditGait(fixture,{frames=96,edges=true,hemCheck=true}={}){
 const {motion,pelvis,legs,boots,collider,hem,vertices,clothEdges}=fixture;
 const surfaces=legs.map(mesh=>({mesh,...surface(mesh)})),ray=new THREE.Ray(),origin=new THREE.Vector3(),direction=new THREE.Vector3(),point=new THREE.Vector3(),end=new THREE.Vector3(),restPelvis=new THREE.Vector3(0,.98,0);
 const rimEdges=clothEdges.filter(e=>e.rimY<hem+.06);
 let penetration=-Infinity,intersections=0,samples=0,missing=0,hemDrift=0,hemStrain=0,rimStrain=0,maximumLift=0,maximumKneeBend=0,minZ=Infinity,maxZ=-Infinity,floorError=0,stanceError=0,worst=null,firstIntersection=null;
 for(let frame=0;frame<frames;frame++){
  const cycle=frame/frames;motion.apply('walk',cycle*1.2);const inverse=pelvis.matrixWorld.clone().invert(),state=motion.getState().rigs[0];
  let frameHem=Infinity;
  for(const v of vertices){
   v.mesh.getVertexPosition(v.index,v.point).applyMatrix4(v.mesh.matrixWorld).applyMatrix4(inverse).add(restPelvis);
   if(Math.abs(v.point.x)<.24&&v.point.y>.25)frameHem=Math.min(frameHem,v.point.y);
   if(hemCheck&&v.rest.y<.9)hemDrift=Math.max(hemDrift,v.point.distanceTo(v.rest));
  }
  collider.refit();
  if(hemCheck)for(const edge of clothEdges)hemStrain=Math.max(hemStrain,Math.abs(edge.a.distanceTo(edge.b)/edge.length-1));
  if(hemCheck)for(const edge of rimEdges)rimStrain=Math.max(rimStrain,Math.abs(edge.a.distanceTo(edge.b)/edge.length-1));
  for(const {mesh,samples:points,edges:lines}of surfaces){
   const transform=inverse.clone().multiply(mesh.matrixWorld);
   for(const local of points){
    point.copy(local).applyMatrix4(transform).add(restPelvis);if(point.y<frameHem+.0001||point.y>1.08)continue;
    origin.set(0,point.y,0);direction.copy(point).sub(origin);const distance=direction.length();direction.normalize();ray.set(origin,direction);
    const hit=collider.distance(ray);if(!Number.isFinite(hit)){if(point.y>frameHem+.005)missing++;continue;}
    if(distance-hit>penetration){penetration=distance-hit;worst={cycle,mesh:mesh.name,point:point.toArray(),hit};}samples++;
   }
   if(edges)for(const [a,b]of lines){
    point.copy(a).applyMatrix4(transform).add(restPelvis);end.copy(b).applyMatrix4(transform).add(restPelvis);
    if(Math.max(point.y,end.y)<frameHem)continue;
    direction.copy(end).sub(point);const length=direction.length();if(length<1e-6)continue;direction.divideScalar(length);ray.set(point,direction);
    const hit=collider.distance(ray,length-1e-6);if(Number.isFinite(hit)){intersections++;firstIntersection||={cycle,mesh:mesh.name,point:point.clone().addScaledVector(direction,hit).toArray()};}
   }
  }
  for(const side of ['left','right']){
   const p=state.landmarks,hip=new THREE.Vector3(...p[side+'Hip']),knee=new THREE.Vector3(...p[side+'Knee']),foot=new THREE.Vector3(...p[side+'Foot']);
   maximumKneeBend=Math.max(maximumKneeBend,Math.PI-hip.sub(knee).angleTo(foot.clone().sub(knee)));minZ=Math.min(minZ,foot.z);maxZ=Math.max(maxZ,foot.z);
  }
  for(const boot of boots){let minimum=Infinity;const p=boot.geometry.attributes.position;
   for(let i=0;i<p.count;i++)minimum=Math.min(minimum,point.fromBufferAttribute(p,i).applyMatrix4(boot.matrixWorld).y);
   maximumLift=Math.max(maximumLift,minimum);floorError=Math.max(floorError,-minimum);
   if(((cycle+(boot.userData.footSupport==='right'?.5:0))%1)<.6)stanceError=Math.max(stanceError,minimum);
  }
 }
 return {id:fixture.item.id,hem,frames,samples,minimumClearance:-penetration,intersections,missing,hemDrift,hemStrain,rimStrain,maximumLift,kneeBendDegrees:THREE.MathUtils.radToDeg(maximumKneeBend),footTravel:maxZ-minZ,floorError,stanceError,worst,firstIntersection,gait:{...motion.getState().rigs[0].gait}};
}
