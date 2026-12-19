import fs from 'node:fs';
import {buildDrifter} from '../../src/engine/assemble.js';
import {geometryGLTF} from './suit-fixture.mjs';

const read=name=>JSON.parse(fs.readFileSync(new URL('../../public/data/'+name+'.json',import.meta.url)));
export const catalogue=read('catalogue');
const [items,registry,overrides,combinations,totemFits,geometryRules,portraitData,profileData]=['collection','trait-coverage','character-overrides','attachment-combinations','totem-attachments','host-geometry-rules','portrait-bindings','attachment-profiles'].map(name=>read('runtime/'+name));
export const data={items,registry,overrides,combinations,totemFits,geometryRules,portraitData,profileData};
export async function drifterFixture(id){
 const record=catalogue.tokens.find(t=>t.id===id);
 return buildDrifter({token:id,record,data,loader:{loadAsync:geometryGLTF},disposeModel:root=>root.removeFromParent()});
}
