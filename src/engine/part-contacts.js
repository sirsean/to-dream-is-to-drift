import * as THREE from 'three';

const geometryBoxes=new WeakMap();
const vector=()=>new THREE.Vector3();

// Weld position seams before finding connected solids. A single material mesh
// can contain an open frame, barrel, grip and fittings; its overall bounds
// would turn all the spaces between those parts into collision surfaces.
export function componentBoxes(geometry){
 if(geometryBoxes.has(geometry))return geometryBoxes.get(geometry);
 const p=geometry.attributes.position,index=geometry.index,parent=Array.from({length:p.count},(_,i)=>i),seams=new Map();
 const active=index?[...new Set(index.array)]:parent.slice();
 const find=i=>parent[i]===i?i:parent[i]=find(parent[i]);
 const join=(a,b)=>{parent[find(a)]=find(b);};
 for(const i of active){
  const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*1e6)).join(',');
  if(seams.has(key))join(i,seams.get(key));else seams.set(key,i);
 }
 for(let i=0;i<(index?.count||p.count);i+=3){const a=index?index.getX(i):i;for(let j=1;j<3;j++)join(a,index?index.getX(i+j):i+j);}
 const groups=new Map(),point=vector();
 for(const i of active){const key=find(i);if(!groups.has(key))groups.set(key,new THREE.Box3());groups.get(key).expandByPoint(point.fromBufferAttribute(p,i));}
 let boxes=[...groups.values()].filter(b=>!b.isEmpty());
 // Thousands of separate hair strands, chips or rivets do not need thousands
 // of broad-phase shapes. Spatially cluster only crowded meshes, preserving a
 // conservative envelope around every component and a fixed runtime budget.
 if(boxes.length>32){
  const partition=(list,budget)=>{
   const bounds=new THREE.Box3();for(const b of list)bounds.union(b);
   if(budget===1||list.length===1)return [bounds];
   const size=bounds.getSize(vector()),axis=size.x>size.y?(size.x>size.z?'x':'z'):(size.y>size.z?'y':'z');
   list.sort((a,b)=>a.min[axis]+a.max[axis]-b.min[axis]-b.max[axis]);
   const middle=list.length>>1,left=Math.floor(budget/2);
   return [...partition(list.slice(0,middle),left),...partition(list.slice(middle),budget-left)];
  };boxes=partition(boxes,32);
 }
 geometryBoxes.set(geometry,boxes);return boxes;
}

// Half edges retain arbitrary attachment rotation, scale and shear. Using the
// full separating-axis test also catches edge crossings with no vertex inside.
export function transformBox(box,matrix,owner=''){
 const center=box.getCenter(vector()).applyMatrix4(matrix),size=box.getSize(vector()).multiplyScalar(.5),e=matrix.elements;
 const edges=[new THREE.Vector3(e[0],e[1],e[2]).multiplyScalar(Math.max(size.x,.00001)),new THREE.Vector3(e[4],e[5],e[6]).multiplyScalar(Math.max(size.y,.00001)),new THREE.Vector3(e[8],e[9],e[10]).multiplyScalar(Math.max(size.z,.00001))];
 const extent=new THREE.Vector3();for(const edge of edges)extent.add(new THREE.Vector3(Math.abs(edge.x),Math.abs(edge.y),Math.abs(edge.z)));
 return {center,edges,extent,owner};
}

export function rigidShapes(object,owner=object.name){
 const shapes=[];
 object.traverseVisible(mesh=>{
  if(!mesh.isMesh||mesh.isSkinnedMesh)return;
  for(const box of componentBoxes(mesh.geometry))shapes.push({box,matrix:()=>mesh.matrixWorld,owner});
 });return shapes;
}
export const worldShapes=shapes=>shapes.map(s=>transformBox(s.box,s.matrix(),s.owner));
const radius=(box,axis)=>box.edges.reduce((sum,e)=>sum+Math.abs(e.dot(axis)),0);

// The exact interval over which two boxes overlap as A translates along d.
// The union of these intervals gives a continuous, minimal contact correction.
export function contactInterval(a,b,d,margin=.003){
 const delta=a.center.clone().sub(b.center),axes=[];
 for(const box of [a,b])for(let i=0;i<3;i++)axes.push(box.edges[i].clone().cross(box.edges[(i+1)%3]));
 for(const x of a.edges)for(const y of b.edges)axes.push(x.clone().cross(y));
 let enter=-Infinity,exit=Infinity;
 for(const axis of axes){
  const length=axis.length();if(length<1e-12)continue;axis.divideScalar(length);
  const separation=delta.dot(axis),speed=d.dot(axis),extent=radius(a,axis)+radius(b,axis)+margin;
  if(Math.abs(speed)<1e-10){if(Math.abs(separation)>=extent)return null;continue;}
  let low=(-extent-separation)/speed,high=(extent-separation)/speed;if(low>high)[low,high]=[high,low];
  enter=Math.max(enter,low);exit=Math.min(exit,high);if(enter>=exit)return null;
 }
 return [enter,exit];
}
export function firstFreeDistance(intervals,start=0){
 let t=start;
 for(const [a,b]of intervals.sort((x,y)=>x[0]-y[0])){if(a>t+1e-8)break;if(b>=t)t=b+1e-6;}
 return t;
}
export function contactIntervals(movers,obstacles,d,margin=.003){
 const result=[];
 for(const a of movers)for(const b of obstacles){
  if(['x','y','z'].some(k=>Math.abs(a.center[k]-b.center[k])>a.extent[k]+b.extent[k]+margin+Math.abs(d[k])*.5))continue;
  const interval=contactInterval(a,b,d,margin);if(interval&&interval[1]>=0&&interval[0]<.5)result.push(interval);
 }
 return result;
}
export function overlaps(movers,obstacles,margin=0){
 const contacts=[],zero=vector();
 for(const a of movers)for(const b of obstacles){if(['x','y','z'].some(k=>Math.abs(a.center[k]-b.center[k])>=a.extent[k]+b.extent[k]+margin))continue;const interval=contactInterval(a,b,zero,margin);if(interval)contacts.push([a.owner,b.owner]);}
 return [...new Map(contacts.map(pair=>[pair.join('|'),pair])).values()];
}
