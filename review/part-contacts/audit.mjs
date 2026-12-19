import fs from 'node:fs';
import assert from 'node:assert/strict';
import {drifterFixture,catalogue,data} from '../../tests/helpers/drifter-fixture.mjs';
const ids=[129,148,2470,1105,1370,781,1,128,5,38];
const weapons=data.items.filter(i=>i.category==='tools-weapons');
for(const weapon of weapons){const token=catalogue.tokens.find(t=>t.equipmentIds.includes(weapon.id));if(token&&!ids.includes(token.id))ids.push(token.id);}
const results=[];
for(const id of ids){
 const start=performance.now(),fixture=await drifterFixture(id),motion=fixture.motion;
 const contacts=motion.getState().rigs[0].contacts;
 let unresolved=0,gripError=0,maxDistance=0,maxHandStep=0,first=null,previous=null;
 const frames=id===129?384:48;
 for(const mode of ['still','idle','walk']){previous=null;for(let i=0;i<frames;i++){
  motion.apply(mode,i/frames*(mode==='walk'?1.2:4));const rig=motion.getState().rigs[0];
  for(const part of rig.contacts.parts){maxDistance=Math.max(maxDistance,part.distance);if(part.unresolved.length){unresolved++;first||={mode,frame:i,part};}}
  for(const grip of Object.values(rig.grips))gripError=Math.max(gripError,grip.error);
  if(previous)maxHandStep=Math.max(maxHandStep,Math.hypot(...rig.landmarks.leftHand.map((v,j)=>v-previous[j])));previous=rig.landmarks.leftHand;
 }}
 const result={id,equipment:fixture.equipment,contacts,frames:frames*3,unresolved,gripError,maxDistance,maxHandStep,first,milliseconds:performance.now()-start};results.push(result);
 fs.writeFileSync('review/part-contacts/geometry-audit.json',JSON.stringify({passed:false,results},null,2));
 console.log(id,unresolved,gripError.toFixed(5),maxDistance.toFixed(3),result.milliseconds.toFixed(0));
}
const failures=results.filter(r=>r.unresolved||r.gripError>.003);fs.writeFileSync('review/part-contacts/geometry-audit.json',JSON.stringify({passed:!failures.length,results},null,2));console.log('FAILURES',failures.map(r=>({id:r.id,first:r.first,gripError:r.gripError})));assert.equal(failures.length,0);
