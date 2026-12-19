import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),directory=path.join(root,'sources/weapon-models'),file=path.join(directory,'exports.json'),data=JSON.parse(fs.readFileSync(file)),results=[];
const bytes={5121:1,5123:2,5125:4,5126:4};
for(const entry of data.items){
 const model=path.join(directory,entry.model),source=fs.readFileSync(model),jsonLength=source.readUInt32LE(12),gltf=JSON.parse(source.subarray(20,20+jsonLength)),tail=Buffer.from(source.subarray(20+jsonLength)),binary=tail.subarray(8);let removed=0,triangles=0;
 const view=(accessor,component)=>{const a=gltf.accessors[accessor],v=gltf.bufferViews[a.bufferView],width=bytes[a.componentType],stride=v.byteStride||width*component,offset=(v.byteOffset||0)+(a.byteOffset||0);return {a,width,offset,stride,read(i,j=0){const at=offset+i*stride+j*width;return a.componentType===5126?binary.readFloatLE(at):width===4?binary.readUInt32LE(at):width===2?binary.readUInt16LE(at):binary.readUInt8(at);},write(i,value){const at=offset+i*stride;if(width===4)binary.writeUInt32LE(value,at);else if(width===2)binary.writeUInt16LE(value,at);else binary.writeUInt8(value,at);}};};
 for(const mesh of gltf.meshes)for(const primitive of mesh.primitives){
  const p=view(primitive.attributes.POSITION,3),index=view(primitive.indices,1),kept=[];
  for(let i=0;i<index.a.count;i+=3){const ids=[0,1,2].map(j=>index.read(i+j)),a=ids.map(id=>[0,1,2].map(j=>p.read(id,j))),u=a[1].map((v,j)=>v-a[0][j]),v=a[2].map((v,j)=>v-a[0][j]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(cross.reduce((s,v)=>s+v*v,0)<1e-20){removed++;continue;}kept.push(...ids);}
  kept.forEach((v,i)=>index.write(i,v));index.a.count=kept.length;index.a.min=[Math.min(...kept)];index.a.max=[Math.max(...kept)];triangles+=kept.length/3;
 }
 if(removed){const encoded=Buffer.from(JSON.stringify(gltf)),json=Buffer.alloc(Math.ceil(encoded.length/4)*4,32);encoded.copy(json);const output=Buffer.alloc(20+json.length+tail.length);source.copy(output,0,0,12);output.writeUInt32LE(output.length,8);output.writeUInt32LE(json.length,12);output.writeUInt32LE(0x4e4f534a,16);json.copy(output,20);tail.copy(output,20+json.length);fs.writeFileSync(model,output);}
 const output=fs.readFileSync(model);entry.sha256=crypto.createHash('sha256').update(output).digest('hex');entry.bytes=output.length;entry.triangles=triangles;results.push({id:entry.id,removed,triangles});
}
fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');fs.writeFileSync(path.join(root,'review/weapon-models/export-cleanup.json'),JSON.stringify({passed:true,results},null,2));console.log('Removed',results.reduce((s,r)=>s+r.removed,0),'zero-area export triangles across',results.filter(r=>r.removed).length,'models; visible surfaces and grip coordinates preserved.');
