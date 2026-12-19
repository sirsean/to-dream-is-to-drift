import * as THREE from 'three';
import {ClothCollider} from './suit-fixture.mjs';

export function armSurfaceFixture(root){
 const torso=[],samples=[],cache=new Map(),skin=root.getObjectsByProperty('isSkinnedMesh',true).filter(o=>o.geometry.attributes.garmentSleeve);
 for(const mesh of skin){
  const p=mesh.geometry.attributes.position,index=mesh.geometry.index,weight=mesh.geometry.attributes.garmentSleeve,side=mesh.geometry.attributes.garmentSide;
  const points=new Map();cache.set(mesh,points);
  const vertex=i=>{if(!points.has(i))points.set(i,new THREE.Vector3());return points.get(i);};
  for(let i=0;i<(index?.count||p.count);i+=3){const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);if(ids.every(i=>weight.getX(i)<.001))torso.push(ids.map(vertex));}
  for(let i=0;i<p.count;i++)if(weight.getX(i)>.90)samples.push({point:vertex(i),side:side?.getX(i)>=0?'left':'right',kind:'sleeve'});
 }
 const rigid=[];root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||!/(?:upper arm|forearm)$/.test(o.name))return;const side=o.name.startsWith('left')?'left':'right',p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const point=new THREE.Vector3();rigid.push({mesh:o,index:i,point});samples.push({point,side,kind:'body'});}});
 const update=()=>{root.updateMatrixWorld(true);for(const [mesh,points]of cache)for(const [i,point]of points)mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);for(const sample of rigid)sample.point.fromBufferAttribute(sample.mesh.geometry.attributes.position,sample.index).applyMatrix4(sample.mesh.matrixWorld);};
 update();const collider=torso.length?new ClothCollider(torso):null,ray=new THREE.Ray();
 return {samples,measure(rig,sides=['left','right']){update();collider?.refit();let checked=0,penetrations=0,maximumDepth=0,worst=null;for(const sample of samples){if(!sides.includes(sample.side))continue;const point=sample.point,shoulder=new THREE.Vector3(...rig.landmarks[sample.side+'Shoulder']);if(point.y<.88||point.y>1.37||point.distanceTo(shoulder)<.18)continue;checked++;ray.origin.copy(point);ray.direction.set(sample.side==='left'?1:-1,0,0);const distance=collider?.distance(ray,.5)??Infinity;let crossings=0,travel=0;while(collider&&travel<.5){const hit=collider.distance(ray,.5-travel);if(!Number.isFinite(hit))break;crossings++;const step=hit+.00001;ray.origin.addScaledVector(ray.direction,step);travel+=step;}if(crossings%2===1&&Number.isFinite(distance)&&distance>.0001){penetrations++;if(distance>maximumDepth){maximumDepth=distance;worst={side:sample.side,kind:sample.kind,point:point.toArray()};}}}return {checked,penetrations,maximumDepth,worst};}};
}
