import * as THREE from 'three';

function finish(material,patch){
 for(const k of ['color','emissive'])if(patch[k]!==undefined)material[k]?.set(patch[k]);
 for(const k of ['opacity','transparent','depthWrite','roughness','metalness','transmission','emissiveIntensity'])if(patch[k]!==undefined)material[k]=patch[k];
 material.needsUpdate=true;return material;
}
function sameBounds(a,b,tolerance){
 const size=Math.max(...b.max.map((v,i)=>v-b.min[i]));const e=tolerance??Math.max(.001,size*.025);
 return a.min.every((v,i)=>Math.abs(v-b.min[i])<=e)&&a.max.every((v,i)=>Math.abs(v-b.max[i])<=e);
}
// Source-qualified pane changes operate on whole disconnected components, not shared seals.
function isolate(mesh,patches,diagnostics){
 const geo=mesh.geometry,p=geo.attributes.position,idx=geo.index?.array||Uint32Array.from({length:p.count},(_,i)=>i),materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 const groups=geo.groups.length?geo.groups:[{start:0,count:idx.length,materialIndex:0}],faceMaterial=new Uint16Array(idx.length/3);
 for(const g of groups)for(let i=g.start;i<g.start+g.count;i+=3)faceMaterial[i/3]=g.materialIndex;
 const parent=Uint32Array.from({length:p.count},(_,i)=>i),find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
 const welded=new Map();for(let i=0;i<p.count;i++){const key=[0,1,2].map(k=>Math.round(p.array[i*p.itemSize+k]*1e5)).join(',');if(welded.has(key))union(i,welded.get(key));else welded.set(key,i);}
 for(let i=0;i<idx.length;i+=3){union(idx[i],idx[i+1]);union(idx[i],idx[i+2]);}
 const boxes=new Map();for(const j of idx){const root=find(j);let b=boxes.get(root);if(!b){b={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};boxes.set(root,b);}for(let k=0;k<3;k++){const v=p.array[j*p.itemSize+k];b.min[k]=Math.min(b.min[k],v);b.max[k]=Math.max(b.max[k],v);}}
 const buckets=materials.map(()=>[]),newMaterials=[...materials],counts=patches.map(()=>0),patchMat=new Map();
 for(let i=0;i<idx.length;i+=3){const mi=faceMaterial[i/3],name=materials[mi]?.name,box=boxes.get(find(idx[i]));let selected=-1;
  for(let j=0;j<patches.length;j++){const q=patches[j];if(q.material!==name)continue;
   if(q.componentBounds){const bounds=Array.isArray(q.componentBounds)?q.componentBounds:[q.componentBounds];if(bounds.some(b=>sameBounds(box,b,q.tolerance)))selected=j; if(selected>=0&&q.boundsOnly){const b=q.boundsOnly,c=[0,1,2].map(k=>(p.array[idx[i]*p.itemSize+k]+p.array[idx[i+1]*p.itemSize+k]+p.array[idx[i+2]*p.itemSize+k])/3);if(!c.every((v,k)=>v>=b.min[k]&&v<=b.max[k]))selected=-1;}}
   else if(q.boundsOnly){const b=q.boundsOnly,c=[0,1,2].map(k=>(p.array[idx[i]*p.itemSize+k]+p.array[idx[i+1]*p.itemSize+k]+p.array[idx[i+2]*p.itemSize+k])/3);if(c.every((v,k)=>v>=b.min[k]&&v<=b.max[k]))selected=j;}
   if(selected>=0)break;
  }
  let target=mi;if(selected>=0){const key=selected+':'+mi;if(!patchMat.has(key)){target=newMaterials.length;const m=finish(materials[mi].clone(),patches[selected]);m.name=materials[mi].name+' · source-qualified region';newMaterials.push(m);buckets.push([]);patchMat.set(key,target);}else target=patchMat.get(key);counts[selected]++;}
  buckets[target].push(idx[i],idx[i+1],idx[i+2]);
 }
 if(counts.some(Boolean)){const isolated=geo.clone();isolated.clearGroups();const sorted=[];for(let j=0;j<buckets.length;j++){const start=sorted.length;for(const index of buckets[j])sorted.push(index);if(buckets[j].length)isolated.addGroup(start,buckets[j].length,j);}isolated.setIndex(sorted);mesh.geometry=isolated;mesh.material=newMaterials;}
 counts.forEach((triangles,i)=>{if(triangles)diagnostics.regionChanges.push({material:patches[i].material,patch:i,triangles});});
}
export function applySourceAppearance(model,item,appearance={}){
 const changes=appearance.materialOverrides?.[item.id]||{},regions=appearance.regionOverrides?.[item.id]||[],diagnostics={materialChanges:[],regionChanges:[],missingRegions:[]};
 model.traverse(o=>{if(!o.isMesh)return;for(const m of(Array.isArray(o.material)?o.material:[o.material]))if(changes[m.name]){finish(m,changes[m.name]);diagnostics.materialChanges.push(m.name);}if(regions.length)isolate(o,regions,diagnostics);});
 for(let i=0;i<regions.length;i++)if(!diagnostics.regionChanges.some(x=>x.patch===i))diagnostics.missingRegions.push({patch:i,material:regions[i].material});
 model.userData.sourceAppearance=diagnostics;return diagnostics;
}
// Color blocks follow the actual sleeve/torso geometry rather than oversized repeated dots.
export function applyCowlCloth(mesh,model,color,frameScale=[1,1,1]){
 model.updateMatrixWorld(true);const factor=new THREE.Vector3(...(Array.isArray(frameScale)?frameScale:[frameScale,frameScale,frameScale]));const transform=new THREE.Matrix4().copy(mesh.matrixWorld),a=mesh.geometry.attributes.position,values=new Float32Array(a.count*3),v=new THREE.Vector3(),sleeve=new THREE.Color(color),torso=new THREE.Color('#292e29');
 for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(transform).multiply(factor);const c=Math.abs(v.x)>.235||v.y>.29?sleeve:torso;c.toArray(values,i*3);}mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('color',new THREE.BufferAttribute(values,3));
 for(const m of(Array.isArray(mesh.material)?mesh.material:[mesh.material])){m.map?.dispose();m.map=null;m.color.set('#ffffff');m.vertexColors=true;m.needsUpdate=true;}
}

export function createSourceHarness(spec){
 const root=new THREE.Group();root.name='Source-qualified carrying straps';const brown=new THREE.MeshStandardMaterial({color:spec.color||'#574837',roughness:.94}),edge=new THREE.MeshStandardMaterial({color:'#2e2a24',roughness:.96}),metal=new THREE.MeshStandardMaterial({color:spec.buckleColor||'#77776a',roughness:.68,metalness:.38});
 const ribbon=(points,width,mat,offset=0)=>{const v=[],idx=[];for(const p of points){v.push(p[0]-width/2,p[1],p[2]+offset,p[0]+width/2,p[1],p[2]+offset);}for(let i=0;i<points.length-1;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.material.side=THREE.DoubleSide;root.add(m);};
 for(const s of[-1,1]){const points=[[s*.15,1.465,-.08],[s*.16,1.49,.045],[s*.155,1.415,.17],[s*.14,1.18,.183],[s*.13,1.035,.155]];ribbon(points,.052,edge);ribbon(points,.043,brown,.002);
  for(const [dx,dy,w,h]of[[-.026,0,.006,.05],[.026,0,.006,.05],[0,-.025,.058,.006],[0,.025,.058,.006],[0,0,.052,.005]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.008),metal);m.position.set(s*.14+dx,1.18+dy,.193);root.add(m);}
 }
 return root;
}

export function projectClothUV(mesh,model,pattern,frameScale=[1,1,1]){
 model.updateMatrixWorld(true);const factor=new THREE.Vector3(...(Array.isArray(frameScale)?frameScale:[frameScale,frameScale,frameScale]));const transform=new THREE.Matrix4().copy(mesh.matrixWorld),a=mesh.geometry.attributes.position,uv=new Float32Array(a.count*2),v=new THREE.Vector3(),foss=pattern==='foss';
 for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(transform).multiply(factor);uv[i*2]=(v.x+(foss?.27:.6))/(foss?.54:1.2);uv[i*2+1]=(v.y+(foss?.34:.45))/(foss?.69:.9);}mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}

// Source-specific colored sleeve bands preserve the pale torso and dark webbing.
export function applyClothBands(mesh,model,spec,frameScale=[1,1,1]){
 model.updateMatrixWorld(true);const factor=new THREE.Vector3(...frameScale),a=mesh.geometry.attributes.position,values=new Float32Array(a.count*3),v=new THREE.Vector3(),base=new THREE.Color(spec.color),bands=spec.sleeveBands.map(b=>({...b,c:new THREE.Color(b.color)}));
 for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).multiply(factor);let c=base;if(Math.abs(v.x)>.225)for(const b of bands){const yy=v.y+(Math.abs(v.x)-.32)*.16;if(yy>=b.min&&yy<=b.max){c=b.c;break;}}c.toArray(values,i*3);}mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('color',new THREE.BufferAttribute(values,3));for(const m of[mesh.material].flat()){m.map?.dispose();m.map=null;m.color.set('#ffffff');m.vertexColors=true;m.needsUpdate=true;}
}
