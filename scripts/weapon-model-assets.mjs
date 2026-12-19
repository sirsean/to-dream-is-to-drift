import fs from 'node:fs';
import path from 'node:path';

// Retain the app's reviewed models through focused refreshes and full imports.
export function weaponModelAssets(root,copyAsset){
  const directory=path.join(root,'sources/weapon-models'),file=path.join(directory,'exports.json');
  if(!fs.existsSync(file))return new Map();
  const source=JSON.parse(fs.readFileSync(file,'utf8'));
  return new Map(source.items.map(entry=>{
    const asset=name=>copyAsset(path.join(directory,name),'reviewed-weapon-models/'+source.revision+'/'+name);
    return [entry.id,{
      models:[asset(entry.model)],triangles:[entry.triangles],bytes:[entry.bytes],materials:entry.materials,
      version:source.revision,
      ...(entry.thumb?{thumb:asset(entry.thumb)}:{}),
      ...(entry.views?.length?{views:entry.views.map(view=>({...view,image:asset(view.image)}))}:{})
    }];
  }));
}
