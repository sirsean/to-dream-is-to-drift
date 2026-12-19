import * as THREE from 'three';
import {mapNFT,normalize} from './traits.js';
import {applyAppearance,poseSuitArm,poseHandGesture} from './appearance.js';
import {createBody,bodyCoverage} from './body.js';
export {createBody} from './body.js';
import {applyHostMasks} from './composition.js';
import {withModelVariant} from './model-variants.js';
import {resolvePortrait,applyPortraitLook} from './portraits.js';
import {createCharacterMotion} from './character-motion.js';
import {applyCarryPose} from './carry-pose.js';
import {suitHemFit} from './suit-gaits.js';
export async function buildDrifter({token,record,data,loader,disposeModel}) {
 const {items,registry,overrides,combinations,totemFits,geometryRules,portraitData,profileData}=data;
 const profiles=profileData.profiles, bodyVisible=true;
 const mapped=mapNFT(record,items,registry,Number(token));
 const nft={token:Number(token),record,...mapped};
 const selection=mapped.selection;
 const adjustment=()=>({position:[0,0,0],rotation:[0,0,0],scale:1});
 const selected=()=>{const all=[...new Set([...Object.values(selection),...(nft.extraIds||[]),...(overrides.tokens[nft.token]?.extraIds||[])])].map(id=>items.find(x=>x.id===id)).filter(Boolean),deduped=all.filter(x=>!registry.rows.some(row=>row.asset_id===x.id&&row.integrations?.some(i=>i.asset_id!==x.id&&all.some(host=>host.id===i.asset_id)))),full=deduped.find(x=>x.composition?.full_body_override);return full?deduped.filter(x=>x.id===full.id||!full.composition.suppress_categories?.includes(x.category)):deduped;};
  const appearance=overrides.tokens[nft?.token]||{};const colorEffect=nft?.effects?.find(e=>e.trait==='suitcolor');const tint=colorEffect?.color;const solid=nft?.effects?.some(e=>e.trait==='suitpattern'&&e.pattern==='solid');
  const headgear=nft?.record.attributes.find(t=>normalize(t.trait_type)==='headgear')?.value||selected().find(x=>x.category==='helmets-masks')?.traitAliases?.find(a=>a.trait_type==='Headgear')?.value;
  const baseChosen=selected(),portrait=resolvePortrait(nft?.token,baseChosen,portraitData),chosen=portrait?[...baseChosen.filter(x=>!portrait.binding.replace_ids?.includes(x.id)),portrait.item]:baseChosen,spec=chosen.map(x=>({x:withModelVariant(x,nft?.record.attributes),a:structuredClone(adjustment(x.id)),p:x===portrait?.item?structuredClone(portrait.attachment):{...profiles[x.id],...combinations.find(c=>c.asset_id===x.id&&normalize(c.headgear)===normalize(headgear))?.profile,...appearance.attachments?.[x.id]}})),body=bodyVisible;
  for(const [id,instances]of Object.entries(appearance.instances||{})){const base=spec.find(s=>s.x.id===id);if(base)for(const patch of instances)spec.push({x:base.x,a:structuredClone(base.a),p:{...structuredClone(base.p),...patch}});}
  for(const s of spec){
   if(s.x.id==='nft-creatures/milo'&&chosen.some(x=>x.id==='backpacks/gerry-stow'))s.p={...s.p,position:[0,1.18,-.333],rotation:[0,180,0]};
   if(s.x.id==='nft-creatures/berg-fane'&&chosen.some(x=>x.id==='backpacks/poacher-pots'))s.p={...s.p,position:[0,1.28,-.31],rotation:[0,180,0],splitPoacherResidents:true};
  }
  for(const s of spec.filter(s=>s.x.category==='nft-totems')){
   if(s.p.inherits_host_transform||s.p.frame==='actor_torso_local')continue;
   const fits=totemFits.filter(f=>f.asset_id===s.x.id&&spec.some(host=>host.x.id===f.host_asset_id));
   const fit=fits.find(f=>f.token_ids.includes(nft?.token))||(!nft?fits[0]:null);if(!fit)continue;
   const host=spec.find(h=>h.x.id===fit.host_asset_id),hp=host.p,hs=Array.isArray(hp.scale)?hp.scale:[hp.scale||1,hp.scale||1,hp.scale||1];
   const mount=new THREE.Vector3(...fit.mount).sub(new THREE.Vector3(...hp.center)).multiply(new THREE.Vector3(...hs.map(v=>v*host.a.scale))).applyEuler(new THREE.Euler(...hp.rotation.map((v,j)=>THREE.MathUtils.degToRad(v+host.a.rotation[j])))).add(new THREE.Vector3(...hp.position.map((v,j)=>v+host.a.position[j])));
   const rotation=fit.rotation.map(THREE.MathUtils.degToRad),cord=new THREE.Vector3(.008,.125,0).applyEuler(new THREE.Euler(...rotation));
   s.motionHost=host.x.id;s.p={...s.p,center:[0,0,0],position:mount.sub(cord).toArray(),rotation:fit.rotation,scale:[1,1,1]};
  }
  for(const s of spec.filter(s=>s.p.inherits_host_transform)){
   const host=spec.find(h=>h.x.id===s.p.host_asset_id);if(!host)continue;
   s.motionHost=host.x.id;s.p=structuredClone(host.p);s.a={position:s.a.position.map((v,i)=>v+host.a.position[i]),rotation:s.a.rotation.map((v,i)=>v+host.a.rotation[i]),scale:s.a.scale*host.a.scale};
  }
  const surfaces=[...(nft?.effects||[]).filter(e=>e.kind==='surface'),...(registry.scrawls?.effects||[]).filter(e=>e.id.startsWith('source-common/')&&chosen.some(x=>x.id===e.host_asset_id))];
  for(const effect of surfaces){
   const host=spec.find(s=>s.x.id===effect.host_asset_id);
   if(effect.host_asset_id!=='actor_world'&&!host)throw Error('Missing inscription host '+effect.host_asset_id);
   spec.push({x:{id:effect.id,name:effect.name,models:effect.models,triangles:effect.triangles,category:'surface-details'},motionHost:host?.x.id,a:host?structuredClone(host.a):{position:[0,0,0],rotation:[0,0,0],scale:1},p:host?structuredClone(host.p):effect.attachment});
  }
  const results=await Promise.allSettled(spec.flatMap(({x})=>x.models.slice(0,1).map(path=>loader.loadAsync(path))));
  if(results.some(x=>x.status==='rejected')){results.filter(x=>x.status==='fulfilled').forEach(x=>disposeModel(x.value.scene));throw Error('A loadout model could not load. Retry or remove that item.');}
  const rigidOnly=chosen.some(x=>x.composition?.full_body_override);
  const pose=applyCarryPose(spec,results,appearance,rigidOnly);
  const roots=[new THREE.Group()],triangles=[0],equipment=[];
  roots.forEach(r=>{r.name='Character loadout';if(body&&!appearance.hideBody&&!chosen.some(x=>x.composition?.full_body_override||x.composition?.hide_neutral_body))r.add(createBody({hideHead:appearance.hideHead||chosen.some(x=>x.hideBodyHead||x.composition?.hide_neutral_head),hideNeck:chosen.some(x=>x.composition?.hide_neutral_neck),hideHands:chosen.some(x=>x.composition?.hide_body_hands||x.composition?.hide_neutral_hands),hideTorso:chosen.some(x=>x.composition?.hide_body_torso),hideArms:appearance.hideArms,coverage:bodyCoverage(chosen),harness:appearance.harness,skinColor:appearance.skinColor,armColor:appearance.armColor,pose}));});
  try{for(const [i,{x,a,p,motionHost}]of spec.entries()){
   if(!p)throw Error('Missing fit profile for '+x.name);
   for(let lod=0;lod<1;lod++){
    const gltf=results[i+lod].value,removed=applyHostMasks(gltf,x.id,lod,chosen,geometryRules),model=gltf.scene,center=p.center||[0,0,0];model.position.set(...center.map(n=>-n));triangles[lod]-=removed;if(x===portrait?.item)triangles[lod]-=await applyPortraitLook(model,portrait.binding,portrait.item);
    const attachment=new THREE.Group();attachment.name=x.id;attachment.userData.itemId=x.id;attachment.userData.motion={category:x.category,hostId:motionHost||p.host_asset_id,position:p.position,anchorTarget:p.anchorTarget,bone:p.motionBone,grip:p.motionGrip,handGesture:!!x.composition?.is_hand_gesture,fullBodyOverride:!!x.composition?.full_body_override};attachment.add(model);
    const host=spec.find(s=>s.x.id===(motionHost||p.host_asset_id));
    applyAppearance(model,x,nft?.effects||[],appearance,p.scale||[1,1,1]);
    if(x.category==='suits'||x.category==='surface-details'&&(p.frame==='actor_world'||host?.x.category==='suits'))poseSuitArm(model,pose,p,{fitHem:x.category==='suits'||host?.x.category==='suits',...suitHemFit(host?.x.id||x.id)});
    if(x.composition?.is_hand_gesture)poseHandGesture(model,pose,p);
    if(p.splitPoacherResidents)model.traverse(o=>{if(!o.isMesh)return;const v=o.geometry.attributes.position;for(let j=0;j<v.count;j++)if(v.getY(j)<0)v.setXYZ(j,v.getX(j),v.getY(j)-.185,v.getZ(j)+.01);v.needsUpdate=true;o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();});
    attachment.position.set(...p.position.map((v,j)=>v+a.position[j]));attachment.rotation.set(...p.rotation.map((v,j)=>THREE.MathUtils.degToRad(v+a.rotation[j])));const scale=Array.isArray(p.scale)?p.scale:[p.scale||1,p.scale||1,p.scale||1];attachment.scale.set(...scale.map(v=>v*a.scale));roots[lod].add(attachment);triangles[lod]+=x.triangles[lod];
   }equipment.push(x.id);
  }}catch(error){for(const r of results)if(r.status==='fulfilled')disposeModel(r.value.scene);for(const root of roots)disposeModel(root);throw error;}
  let motion;try{motion=createCharacterMotion(roots,{pose,rigidOnly});}catch(error){roots.forEach(disposeModel);throw error;}
  return {models:roots,motion,triangles,equipment,portrait:portrait?{id:portrait.item.id,status:portrait.binding.status,sourceToken:portrait.binding.source_token||nft.token}:null,hasFitBody:body&&!appearance.hideBody&&!chosen.some(x=>x.composition?.full_body_override||x.composition?.hide_neutral_body),graphic:nft?.effects?.find(e=>e.kind==='graphic'),environment:nft?.effects?.find(e=>e.kind==='environment'),pending:[...(nft?.unmapped||[])]};
}
