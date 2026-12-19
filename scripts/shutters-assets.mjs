import fs from 'node:fs';
import path from 'node:path';

export const shuttersId='helmets-masks/shutters';
export function shuttersAssets(root,copyAsset){
  const directory=path.join(root,'sources/shutters');
  const record=JSON.parse(fs.readFileSync(path.join(directory,'export.json'),'utf8'));
  const asset=name=>copyAsset(path.join(directory,name),'printable-shutters-v03/'+name);
  const filename='shutters-printable-v03-3mf.zip';
  return {attachment:record.attachment,item:{
    models:[asset(record.model)],triangles:[record.triangles],bytes:[record.bytes],
    materials:record.materials,version:'wearable-v03',
    views:record.views.map(view=>({...view,image:asset(view.image)})),
    printable:{url:asset(filename),filename,bytes:fs.statSync(path.join(directory,filename)).size,revision:'v03'}
  }};
}
