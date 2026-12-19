// Shared by the renderer and the complete collection audit. Every input trait
// receives an explicit outcome, including unknown future metadata fields.
export const normalize=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').replace(/^the/,'');
export const canonicalTrait=s=>normalize(s)==='suitaccessories'?'suitaccessory':normalize(s);
// Keep exact metadata values distinct: punctuation and leading "The" identify
// separate graphic variants in this collection. Loose names are fallback only.
export const traitKey=(type,value)=>canonicalTrait(type)+'::'+String(value??'').normalize('NFKC').trim().toLowerCase();
export const equipmentCategories={headgear:['helmets-masks','mouth-machines'],accessory:['tools-weapons'],suit:['suits'],backpack:['backpacks'],suitaccessory:['nft-suit-accessories'],headgearaccessory:['nft-headgear-accessories'],totem:['nft-totems'],creatureplant:['nft-creatures'],mechsuit:['nft-mechs']};
export function mapNFT(record,items,registry={rows:[]},token=Number(record.name?.match(/#(\d+)/)?.[1])){
 const selection={},unmapped=[],matched=[],outcomes=[],effects=[],extraIds=[];
 const rows=new Map(registry.rows.map(r=>[traitKey(r.trait,r.value),r]));
 for(const t of record.attributes||[]){
  const type=canonicalTrait(t.trait_type),label=t.trait_type+': '+t.value,key=traitKey(t.trait_type,t.value),entry=rows.get(key);
  const empty=/^(none|nothing|na|empty)?$/i.test(String(t.value).trim());
  let outcome={trait:t.trait_type,value:t.value,key,status:'pending',label};
  if(empty||entry?.render_kind==='absence')outcome.status='absence';
  else if(['phase','class'].includes(type)||entry?.render_kind==='metadata')outcome.status='metadata';
  else if(entry?.render_kind==='conditional'&&type==='scrawls'){
   const binding=registry.scrawls?.bindings.find(b=>b.token_id===Number(token));
   if(binding){
    outcome.status=binding.effect_ids.length?'surface':'source-limited';outcome.note=binding.source_note;
    for(const id of binding.effect_ids){const effect=registry.scrawls.effects.find(e=>e.id===id);if(!effect)throw Error('Missing source inscription '+id);effects.push({...effect,kind:'surface',trait:type});}
   }
  }
  else {
   const integrated=entry?.integrations?.find(i=>record.attributes.some(a=>traitKey(a.trait_type,a.value)===traitKey(i.when.trait,i.when.value)));
   let item=integrated?items.find(x=>x.id===integrated.asset_id):entry?.render_kind==='model'?items.find(x=>x.id===entry.asset_id):null;
   if(!item&&!entry)item=items.find(x=>x.traitAliases?.some(a=>traitKey(a.trait_type,a.value)===key));
   if(!item&&!entry&&equipmentCategories[type])item=items.find(x=>equipmentCategories[type].includes(x.category)&&normalize(x.name)===normalize(t.value));
   if(item){
    outcome.status=integrated?'integrated':'model';outcome.assetId=item.id;outcome.fit=entry?.fit_status||'provisional';
    // Compound designs and creature-valued headgear can occupy a different
    // category while retaining their exact metadata identity.
    if(equipmentCategories[type]?.includes(item.category))selection[item.category]=item.id;else extraIds.push(item.id);
   }else if(entry?.render_kind==='material'||entry?.render_kind==='environment'||entry?.render_kind==='graphic'){
    outcome.status=entry.render_kind;outcome.effect=entry.effect;effects.push({...entry.effect,kind:entry.render_kind,trait:type});
   }
  }
  outcomes.push(outcome);
  if(outcome.status==='pending')unmapped.push(label);else matched.push(label);
 }
 return{selection,extraIds:[...new Set(extraIds)],unmapped,matched,outcomes,effects};
}
