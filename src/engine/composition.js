import * as THREE from 'three';

// Rules are compiled only after validating their exact source GLB digest.
// Match GLTFLoader's primitive association, never a broad material guess.
export function applyHostMasks(gltf,itemId,lod,chosen,rules){
 let removed=0;
 for(const rule of rules.filter(r=>r.asset_id===itemId&&chosen.some(x=>x.id===r.load_replacement_asset))){
  const masks=rule.exports.find(x=>x.lod===lod).masks;
  gltf.scene.traverse(mesh=>{
   if(!mesh.isMesh)return;const association=gltf.parser.associations.get(mesh);
   const mask=masks.find(m=>association?.meshes===m.mesh&&association?.primitives===m.primitive);if(!mask)return;
   const indices=mesh.geometry.getIndex();if(!indices)throw Error('Expected indexed host primitive');
   const keep=[];for(let i=0;i<indices.count;i+=3){const t=i/3;if(mask.remove_triangle_ranges_inclusive.some(([a,b])=>t>=a&&t<=b))removed++;else keep.push(indices.getX(i),indices.getX(i+1),indices.getX(i+2));}
   mesh.geometry.setIndex(new THREE.BufferAttribute(new indices.array.constructor(keep),1));
  });
 }
 return removed;
}
