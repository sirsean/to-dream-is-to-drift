import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mapNFT } from '../src/engine/traits.js';
import { shuttersAssets, shuttersId } from './shutters-assets.mjs';
import { weaponModelAssets } from './weapon-model-assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.resolve(process.env.FRINGE_SOURCE || path.join(root, '../viewer/dist'));
const media = path.join(root, 'public/media');
const data = path.join(root, 'public/data');
const read = name => JSON.parse(fs.readFileSync(path.join(source, name), 'utf8'));
const write = (name, value) => { const p = path.join(data, name); fs.mkdirSync(path.dirname(p), {recursive: true}); fs.writeFileSync(p, JSON.stringify(value)); };
fs.mkdirSync(media, {recursive: true});
const manifest = { schemaVersion: 1, importedAt: new Date().toISOString(), source: 'reviewed-fringe-viewer', files: {}, sources: {}, remoteArtwork: 0 };
const aliases = new Map();
const mediaManifestPath=path.join(root,'worker/media-manifest.json');
const previousMedia=fs.existsSync(mediaManifestPath)?JSON.parse(fs.readFileSync(mediaManifestPath,'utf8')):[];
function copyAsset(absolute, reference) {
  if (aliases.has(absolute)) return aliases.get(absolute);
  if (!fs.existsSync(absolute)) throw Error('Missing reviewed asset: ' + reference);
  const bytes = fs.readFileSync(absolute);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const filename = sha256.slice(0, 24) + path.extname(absolute).toLowerCase();
  const target = path.join(media, filename);
  if (!fs.existsSync(target)) fs.writeFileSync(target, bytes);
  const url = '/media/' + filename;
  manifest.files[url] = { sha256, bytes: bytes.length };
  manifest.sources[reference] = url;
  aliases.set(absolute, url);
  return url;
}
function rewrite(value, key) {
  if (typeof value === 'string' && /^assets\/.+\.(glb|webp|png|jpe?g)$/.test(value)) {
    const absolute=path.join(source,value);
    return fs.existsSync(absolute)?copyAsset(absolute,value):value;
  }
  if (Array.isArray(value)) return (key === 'models' || key === 'triangles' || key === 'bytes' ? value.slice(0, 1) : value).map(v => rewrite(v));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,rewrite(v,k)]));
  return value;
}
const rawItems = read('collection.json');
// Keep reviewed project-specific replacements through every future import.
const shuttersOverride=shuttersAssets(root,copyAsset);
const shutters=rawItems.find(item=>item.id===shuttersId);
if(!shutters)throw Error('The source catalogue is missing Shutters.');
Object.assign(shutters,shuttersOverride.item);
const weaponOverrides=weaponModelAssets(root,copyAsset);
for(const item of rawItems)if(weaponOverrides.has(item.id))Object.assign(item,weaponOverrides.get(item.id));
const platePath=path.join(root,'.local/plates.json');
const plates=fs.existsSync(platePath)?JSON.parse(fs.readFileSync(platePath,'utf8')):{};
const pilotPath=path.join(root,'.local/schematic-pilots-web.json');
const pilots=fs.existsSync(pilotPath)?JSON.parse(fs.readFileSync(pilotPath,'utf8')):{};
for(const item of rawItems){
  const thumb=path.join(root,'.local/equipment-thumbs',item.id.replaceAll('/','--')+'.webp');
  if(fs.existsSync(thumb)&&!weaponOverrides.get(item.id)?.thumb)item.thumb=copyAsset(thumb,'equipment-thumbs/'+item.id+'.webp');
  if(!item.views?.length&&plates[item.id]) item.views=plates[item.id].map(view=>({label:view.label,kind:view.kind,image:copyAsset(view.absolute,view.source)}));
  if(pilots[item.id])for(const view of item.views||[])if(view.kind==='generated-interpretation')view.schematicImage=pilots[item.id];
}
const rawRegistry = read('trait-coverage.json');
const rawTokens = read('drifters.json');
const overrides = read('character-overrides.json');
const runtimeNames = ['collection.json','attachment-profiles.json','trait-coverage.json','character-overrides.json','attachment-combinations.json','totem-attachments.json','host-geometry-rules.json','portrait-bindings.json'];
for (const name of runtimeNames) {
  let value = name==='collection.json'?rawItems:read(name);
  if(name==='attachment-profiles.json')value.profiles[shuttersId]=shuttersOverride.attachment;
  if(name==='collection.json') value=value.map(item=>Object.fromEntries(Object.entries(item).filter(([key])=>!['changes','sourceImage','refinementReview','structuralReviewV5','limitations'].includes(key))));
  if(name==='trait-coverage.json') value={rows:value.rows.map(row=>Object.fromEntries(Object.entries(row).filter(([key])=>['trait','value','render_kind','asset_id','integrations','effect','fit_status'].includes(key)))),scrawls:value.scrawls};
  if(name==='portrait-bindings.json') delete value.source_review;
  if (name === 'trait-coverage.json') { delete value.localOriginalImagePaths; delete value.localOriginalTokens; }
  write('runtime/' + name, rewrite(value));
}
const runtimeItems = JSON.parse(fs.readFileSync(path.join(data,'runtime/collection.json'),'utf8'));
const groups = {
  'helmets-masks':'headgear','mouth-machines':'mouth-machines','suits':'suits','backpacks':'backpacks','tools-weapons':'weapons-tools',
  'nft-headgear-accessories':'accessories','nft-suit-accessories':'accessories','nft-totems':'totems','nft-creatures':'creatures',
  'nft-mechs':'mechs','character-parts':'features','nft-death-features':'features'
};
const reverse = Object.fromEntries(rawItems.map(i=>[i.id,[]]));
const facets = {};
const artworkSources = {};
const tokens = Object.entries(rawTokens.tokens).map(([number,record]) => {
  const id = Number(number);
  const mapped = mapNFT(record,rawItems,rawRegistry,id);
  const equipmentIds = [...new Set([...mapped.outcomes.map(o=>o.assetId),...Object.values(mapped.selection),...mapped.extraIds,...(overrides.tokens[number]?.extraIds||[])].filter(Boolean))];
  for (const equipment of equipmentIds) reverse[equipment]?.push(id);
  for (const attribute of record.attributes) {
    const values = facets[attribute.trait_type] ||= {};
    values[attribute.value] = (values[attribute.value]||0)+1;
  }
  artworkSources[number] = record.image;
  const local = kind => {
    const absolute = path.join(root,'.local/portraits',`${number}-${kind}.webp`);
    return fs.existsSync(absolute) ? copyAsset(absolute,`portraits/${number}-${kind}.webp`) : null;
  };
  const original = local('original') || '/api/artwork/'+id;
  const thumb = local('thumb') || original;
  if (original.startsWith('/api/')) manifest.remoteArtwork++;
  return {id,name:record.name,original,thumb,attributes:record.attributes,equipmentIds};
});
const items = runtimeItems.map((item,index)=>({
  id:item.id, name:item.name, category:item.category, group:groups[item.category]||'features',
  description:item.description||'', original:item.original, thumb:item.thumb||item.original,
  source:item.source, sourceType:item.sourceType||'compendium', views:item.views||[], traits:item.traitAliases||[],
  tokenIds:reverse[item.id]||[], plate:String(index+1).padStart(3,'0'),
  variantParent:item.id==='tools-weapons/nft-dugall-2470-launcher'?'tools-weapons/nft-freight-flinger':null,
  ...(item.printable?{printable:item.printable}:{})
}));
write('catalogue.json',{items,tokens,facets,provenance:{contract:rawTokens.contract,metadataBlock:rawTokens.ethereumBlock,retrievedAt:rawTokens.retrievedAt}});
write('artwork-sources.json',artworkSources);
write('artwork-local.json',Object.fromEntries(tokens.filter(t=>t.original.startsWith('/media/')).map(t=>[t.id,t.original])));
write('token-ids.json',tokens.map(t=>t.id));
// Previously published immutable URLs remain available to already-open pages.
fs.writeFileSync(mediaManifestPath,JSON.stringify([...new Set([...previousMedia,...Object.keys(manifest.files)])]));
fs.writeFileSync(path.join(root,'worker/download-manifest.json'),JSON.stringify(Object.fromEntries(items.filter(i=>i.printable).map(i=>[i.printable.url,i.printable.filename]))));
fs.writeFileSync(path.join(root,'worker/token-ids.json'),JSON.stringify(tokens.map(t=>t.id)));
fs.writeFileSync(path.join(root,'review/import-manifest.json'),JSON.stringify(manifest,null,2));
console.log(`Imported ${items.length} equipment records, ${tokens.length} Drifters, ${Object.keys(manifest.files).length} unique assets; ${manifest.remoteArtwork} remote originals.`);
