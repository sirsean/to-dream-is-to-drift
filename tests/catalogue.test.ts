import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {equipmentResults,drifterResults} from '../src/catalogue';
import type {Catalogue} from '../src/types';
const data=JSON.parse(fs.readFileSync('public/data/catalogue.json','utf8')) as Catalogue;
test('equipment groups, name search, and full-result ordering',()=>{
  const headgear=equipmentResults(data.items,new URLSearchParams('category=headgear'));assert(headgear.length>0);assert(headgear.every(i=>i.group==='headgear'));
  const astromask=equipmentResults(data.items,new URLSearchParams('q=ASTROMASK'));assert(astromask.some(i=>i.id==='helmets-masks/astromask'));
  const ordered=equipmentResults(data.items,new URLSearchParams('sort=name'));assert.deepEqual(ordered.map(i=>i.name),[...ordered].map(i=>i.name).sort((a,b)=>a.localeCompare(b)));
});
test('padded token number resolves exactly and invalid numbers are empty',()=>{assert.deepEqual(drifterResults(data.tokens,new URLSearchParams('q=0042')).map(t=>t.id),[42]);assert.equal(drifterResults(data.tokens,new URLSearchParams('q=3508')).length,0);});
test('trait filters OR within an attribute and AND across attributes',()=>{
  const params=new URLSearchParams();params.append('trait.Headgear','Astromask');params.append('trait.Headgear','BC Shiner');params.set('trait.Suit Color','White');
  const result=drifterResults(data.tokens,params);assert(result.length>0);assert(result.every(t=>t.attributes.some(a=>a.trait_type==='Headgear'&&['Astromask','BC Shiner'].includes(a.value))&&t.attributes.some(a=>a.trait_type==='Suit Color'&&a.value==='White')));
});
test('owner and equipment filters intersect; an empty owned set remains empty',()=>{assert.equal(drifterResults(data.tokens,new URLSearchParams(),new Set()).length,0);assert.deepEqual(drifterResults(data.tokens,new URLSearchParams('q=42'),new Set([1,42])).map(t=>t.id),[42]);const item=data.items.find(i=>i.id==='helmets-masks/astromask')!;assert.deepEqual(drifterResults(data.tokens,new URLSearchParams({equipment:item.id})).map(t=>t.id),item.tokenIds);});
