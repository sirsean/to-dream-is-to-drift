import * as THREE from 'three';
import {recolorPortraitPixels} from './portrait-palette.js';
import {fitTempleVertex} from './portrait-fit.js';
// NFT face identity comes from the artwork review, independently of equipment traits.
export function resolvePortrait(token,chosen,data){
 if(!token||chosen.some(x=>x.composition?.full_body_override))return null;
 const binding=data.tokens[String(token)];if(!binding||['protected-existing','reviewed-hidden'].includes(binding.status))return null;
 if(!['candidate','reviewed-source'].includes(binding.status))throw Error('This source portrait is still awaiting review.');
 const portrait=data.portraits[binding.portrait_id];if(!portrait||!portrait.models?.length||!portrait.triangles?.length)throw Error('This portrait model is incomplete. Please retry.');
 if(chosen.some(x=>x.composition?.hide_neutral_head||x.hideBodyHead)&&!binding.replace_ids?.length)throw Error('This portrait conflicts with an existing anatomical replacement.');
 const attachment=binding.attachment||portrait.attachment||{position:[0,1.65,0],rotation:[0,0,0],scale:[1,1,1],center:[0,0,0]};
 for(const name of['position','rotation','scale','center'])if(attachment[name]&&(!Array.isArray(attachment[name])||attachment[name].length!==3||!attachment[name].every(Number.isFinite)))throw Error('The portrait fit is invalid.');
 if(binding.hair_temple_fit&&['forward','inset','lower'].some(k=>!Number.isFinite(binding.hair_temple_fit[k])||Math.abs(binding.hair_temple_fit[k])>.05))throw Error('The source hair fit is invalid.');
 return{binding,item:{...portrait,id:binding.portrait_id,name:portrait.name||'Source face and hair',category:'nft-portraits',hideBodyHead:true,composition:{hide_neutral_head:true,hide_neutral_neck:true}},attachment};
}

export async function applyPortraitLook(model,binding,portrait){
 const ownTexture=binding.skin_texture&&typeof document!=='undefined'?await new THREE.TextureLoader().loadAsync(binding.skin_texture):null;if(ownTexture){ownTexture.flipY=false;ownTexture.colorSpace=THREE.SRGBColorSpace;ownTexture.wrapS=ownTexture.wrapT=THREE.ClampToEdgeWrapping;}
 let removed=0;
 model.traverse(o=>{
  if(!o.isMesh)return;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  if(binding.hair_temple_fit){
   const g=o.geometry,groups=g.groups.length?g.groups:[{start:0,count:g.index?.count||g.attributes.position.count,materialIndex:0}],vertices=new Set();
   for(const group of groups)if(/Source hair color and flow/.test(materials[group.materialIndex]?.name||''))for(let i=group.start;i<group.start+group.count;i++)vertices.add(g.index?g.index.getX(i):i);
   if(vertices.size){o.geometry=g.clone();const p=o.geometry.attributes.position;for(const i of vertices)p.setXYZ(i,...fitTempleVertex(p.getX(i),p.getY(i),p.getZ(i),binding.hair_temple_fit));p.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();g.dispose();}
  }
  if(binding.hide_hair||binding.hair_cutoff!==undefined){
   const g=o.geometry,old=g.index,positions=g.attributes.position,indices=[];const groups=g.groups.length?g.groups:[{start:0,count:old?.count||positions.count,materialIndex:0}];const kept=[];
   for(const group of groups){const start=indices.length,material=materials[group.materialIndex];const hair=/Source hair color and flow/.test(material?.name||'');for(let i=group.start;i<group.start+group.count;i+=3){const tri=[0,1,2].map(k=>old?old.getX(i+k):i+k),above=binding.hair_cutoff===undefined||tri.reduce((v,k)=>v+positions.getY(k),0)/3>binding.hair_cutoff;if(hair&&above){removed++;continue;}indices.push(...tri);}kept.push({start,count:indices.length-start,materialIndex:group.materialIndex});}
   if(removed){o.geometry=g.clone();o.geometry.setIndex(indices);o.geometry.clearGroups();for(const group of kept)o.geometry.addGroup(group.start,group.count,group.materialIndex);g.dispose();}
  }
  for(const material of materials){
   const kind=/Source facial color and ink/.test(material.name)?'skin':/Source hair color and flow/.test(material.name)?'hair':null;
   if(kind==='skin'&&ownTexture){material.map?.dispose();material.map=ownTexture;material.needsUpdate=true;continue;}
   if(!kind||!material.map)continue;
   const image=material.map.image;if(!image?.width||!image.height)continue;
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),p=pixels.data;
   recolorPortraitPixels(p,kind,portrait.hair_style,portrait.palette,binding.palette,binding.hair_fill_mode);
   ctx.putImageData(pixels,0,0);const previous=material.map;material.map=previous.clone();material.map.image=canvas;material.map.needsUpdate=true;previous.dispose();material.needsUpdate=true;
  }
 });return removed;
}
