import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {weaponModelAssets} from './weapon-model-assets.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const write=(name,value)=>fs.writeFileSync(path.join(root,name),JSON.stringify(value));
const manifest=read('review/import-manifest.json'),catalogue=read('public/data/catalogue.json'),collection=read('public/data/runtime/collection.json');
const overrides=weaponModelAssets(root,(absolute,reference)=>{
  const bytes=fs.readFileSync(absolute),sha256=createHash('sha256').update(bytes).digest('hex');
  const url='/media/'+sha256.slice(0,24)+path.extname(absolute).toLowerCase();
  if(!fs.existsSync(path.join(root,'public',url)))fs.copyFileSync(absolute,path.join(root,'public',url));
  manifest.files[url]={sha256,bytes:bytes.length};manifest.sources[reference]=url;return url;
});
for(const [id,override] of overrides){
  const item=collection.find(i=>i.id===id),record=catalogue.items.find(i=>i.id===id);
  if(!item||!record)throw Error('Missing weapon '+id);
  Object.assign(item,override);
  if(override.views)record.views=override.views;
  if(override.thumb)record.thumb=override.thumb;
}
write('public/data/runtime/collection.json',collection);write('public/data/catalogue.json',catalogue);
manifest.updatedAt=new Date().toISOString();write('review/import-manifest.json',manifest);
write('worker/media-manifest.json',[...new Set([...read('worker/media-manifest.json'),...Object.keys(manifest.files)])]);
console.log('Refreshed',overrides.size,'weapon models; attachment records and carrying fits preserved.');
