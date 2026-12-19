import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const records=JSON.parse(fs.readFileSync(path.join(root,'../viewer/dist/drifters.json'),'utf8')).tokens;
const directory=path.join(root,'.local/artwork-cache');fs.mkdirSync(directory,{recursive:true});
let done=0,failed=0,index=0;
const queue=Object.entries(records).filter(([id])=>!fs.existsSync(path.join(root,`../assets/nft-reference/full/${id}.jpeg`))&&!fs.existsSync(path.join(directory,id+'.jpeg')));
console.log('Artwork originals to cache:',queue.length);
async function run(){while(index<queue.length){const [id,record]=queue[index++];let success=false;for(let attempt=0;attempt<3&&!success;attempt++){try{const canonical=new URL(record.image);canonical.hostname='arweave.net';const response=await fetch(attempt===1?canonical:record.image,{signal:AbortSignal.timeout(35000)});if(!response.ok)throw Error('Upstream unavailable');const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>12*1024*1024||bytes[0]!==255||bytes[1]!==216)throw Error('Unexpected artwork file');fs.writeFileSync(path.join(directory,id+'.jpeg'),bytes);success=true;}catch{if(attempt===2)failed++;}}done++;if(done%100===0)console.log('Artwork cached',done,'/',queue.length,'failures',failed);}}
await Promise.all(Array.from({length:16},run));
console.log('Artwork caching complete:',done,'attempted;',failed,'failed.');
