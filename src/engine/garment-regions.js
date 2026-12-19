import * as THREE from 'three';

// Preserve complete, separately authored sleeves through material/UV seams.
// Garments with genuinely joined torso/arm topology retain the spatial fit.
export function detachedSleeveRegions(model,placement){
 const meshes=[],parent=[],points=[],seams=new Map();let count=0;
 const find=i=>{let r=i;while(parent[r]!==r)r=parent[r];while(parent[i]!==i){const next=parent[i];parent[i]=r;i=next;}return r;};
 const join=(a,b)=>{parent[find(a)]=find(b);};
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const p=mesh.geometry.attributes.position,index=mesh.geometry.index,start=count,transform=placement.clone().multiply(mesh.matrixWorld);
  meshes.push({mesh,start,count:p.count});
  for(let i=0;i<p.count;i++){
   const id=count++,v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(transform);points[id]=v;parent[id]=id;
   const key=v.toArray().map(n=>Math.round(n*1e6)).join(',');
   if(seams.has(key))join(id,seams.get(key));else seams.set(key,id);
  }
  for(let i=0;i<(index?.count||p.count);i+=3){const a=start+(index?index.getX(i):i);for(let j=1;j<3;j++)join(a,start+(index?index.getX(i+j):i+j));}
 });
 const groups=new Map();
 for(let i=0;i<count;i++){
  const key=find(i);if(!groups.has(key))groups.set(key,{ids:[],box:new THREE.Box3()});
  const group=groups.get(key);group.ids.push(i);group.box.expandByPoint(points[i]);
 }
 const sleeves={left:[],right:[]},torso=[];
 for(const group of groups.values()){
  const b=group.box,c=b.getCenter(new THREE.Vector3()),side=c.x>=0?'left':'right';
  if(Math.abs(c.x)>.23&&b.max.y>1.25&&b.min.y<.90&&b.max.y-b.min.y>.45&&
   (b.min.x>=-.025||b.max.x<=.025)&&Math.max(Math.abs(b.min.x),Math.abs(b.max.x))>.40){group.side=side;sleeves[side].push(group);}
  else if(b.min.x<-.10&&b.max.x>.10&&b.min.y<1.1&&b.max.y>1.3){group.body=true;torso.push(group);}
 }
 if(!sleeves.left.length||!sleeves.right.length||!torso.length)return new Map();
 const seeds={left:sleeves.left.flatMap(g=>g.ids),right:sleeves.right.flatMap(g=>g.ids),torso:torso.flatMap(g=>g.ids)};
 const distance=(point,ids)=>{let best=Infinity;for(const id of ids)best=Math.min(best,point.distanceToSquared(points[id]));return best;};
 for(const group of groups.values()){
  if(group.side||group.body)continue;
  const center=group.box.getCenter(new THREE.Vector3());if(Math.abs(center.x)<.15)continue;
  const side=center.x>=0?'left':'right';let arm=0,body=0;
  for(let j=0;j<Math.min(16,group.ids.length);j++){
   const point=points[group.ids[Math.floor(j*group.ids.length/Math.min(16,group.ids.length))]];
   arm+=distance(point,seeds[side]);body+=distance(point,seeds.torso);
  }
  if(arm<body*.9)group.side=side;
 }
 const tags=new Int8Array(count).fill(2);
 for(const group of groups.values())for(const id of group.ids)tags[id]=group.side?(group.side==='left'?1:-1):group.body?0:2;
 return new Map(meshes.map(({mesh,start,count})=>[mesh,tags.slice(start,start+count)]));
}

// Fit the inner upper sleeve against the actual coat surface once, before
// skinning. This preserves room at the armpit without moving the cuff/grip.
export function sleeveTorsoClearance(model,placement,regions){
 const triangles=[],ray=new THREE.Ray(),hit=new THREE.Vector3();
 model.traverse(mesh=>{
  const tags=regions.get(mesh);if(!tags)return;
  const p=mesh.geometry.attributes.position,index=mesh.geometry.index,transform=placement.clone().multiply(mesh.matrixWorld);
  for(let i=0;i<(index?.count||p.count);i+=3){
   const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);if(!ids.every(i=>tags[i]===0))continue;
   const points=ids.map(i=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(transform));
   const box=new THREE.Box3().setFromPoints(points);triangles.push({points,box});
  }
 });
 return (point,sign,along)=>{
  const blend=THREE.MathUtils.smoothstep(along,.10,.45)*(1-THREE.MathUtils.smoothstep(along,1.1,1.5));
  if(!blend)return;
  ray.origin.set(0,point.y,point.z);ray.direction.set(sign,0,0);let surface=0;
  for(const {points,box}of triangles){
   if(point.y<box.min.y||point.y>box.max.y||point.z<box.min.z||point.z>box.max.z)continue;
   if(ray.intersectTriangle(...points,false,hit))surface=Math.max(surface,hit.x*sign);
  }
  // Reserve room for the upper-arm swing as well as the standing fit.
  if(surface)point.x+=sign*Math.max(0,surface+.045-point.x*sign)*blend;
 };
}
