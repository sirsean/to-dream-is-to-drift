import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {signedR2Client} from './s3-client.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const account=process.env.CLOUDFLARE_ACCOUNT_ID||'f400e5cfc5e8cd621a3c3f9264a92bc4';
const token=process.env.CLOUDFLARE_API_TOKEN;if(!token)throw Error('CLOUDFLARE_API_TOKEN is not configured.');
const bucket='to-dream-is-to-drift';
let signed=null;
if(process.env.R2_UPLOAD_TRANSPORT!=='rest'){try{signed=await signedR2Client();console.log('Using signed S3 uploads; credentials remain in process memory.');}catch{console.log('Signed upload credentials unavailable; using the resumable REST transport.');}}
const manifest=JSON.parse(fs.readFileSync(path.join(root,'review/import-manifest.json'),'utf8'));
const checkpointPath=path.join(root,'.local/r2-uploaded.json');
fs.mkdirSync(path.dirname(checkpointPath),{recursive:true});
const checkpoint=fs.existsSync(checkpointPath)?JSON.parse(fs.readFileSync(checkpointPath,'utf8')):{};
const jobs=Object.entries(manifest.files).filter(([url,record])=>checkpoint[url]!==record.sha256).map(([url,record])=>({url,record,file:path.join(root,'public',url)}));
if(fs.existsSync(path.join(root,'.local/ownership.json'))){
  const existing=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}/objects/state/ownership.json`,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
  if(existing.status===404)jobs.push({url:'/media/state/ownership.json',record:{sha256:null},file:path.join(root,'.local/ownership.json')});
  else if(existing.ok)console.log('Retaining the live ownership snapshot; media upload will not overwrite it.');
  else throw Error('Could not verify the live ownership snapshot ('+existing.status+').');
  await existing.arrayBuffer();
}
let index=0,done=0,cooldown=0,throttles=0;const failures=[];
const types={glb:'model/gltf-binary',webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',json:'application/json',zip:'application/zip'};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function save(){fs.writeFileSync(checkpointPath,JSON.stringify(checkpoint));}
async function upload(job){
  const body=fs.readFileSync(job.file),key=job.url.slice(7),contentType=types[key.split('.').pop()]||'application/octet-stream';
  for(let attempt=0;attempt<20;attempt++){
    if(Date.now()<cooldown)await sleep(cooldown-Date.now());
    let response;
    try{const headers={'Content-Type':contentType,'Cache-Control':key.startsWith('state/')?'no-store':'public,max-age=31536000,immutable'};response=signed?await signed.client.fetch(signed.base+key,{method:'PUT',headers,body,signal:AbortSignal.timeout(45000)}):await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}/objects/${key}`,{method:'PUT',headers:{...headers,Authorization:'Bearer '+token},body,signal:AbortSignal.timeout(45000)});}catch{if(attempt===19)throw Error('Upload connection failed');await sleep(1000*(attempt+1));continue;}
    if(response.ok){await response.arrayBuffer();if(job.record.sha256)checkpoint[job.url]=job.record.sha256;return;}
    if(response.status===429){throttles++;const delay=Math.max(10000,Math.min(60000,Number(response.headers.get('Retry-After')||60)*1000));cooldown=Math.max(cooldown,Date.now()+delay);if(throttles%10===1)console.log('Cloudflare requested a brief upload pause; progress is saved.');await response.arrayBuffer();continue;}
    if(response.status>=500){await response.arrayBuffer();await sleep(1000*(attempt+1));continue;}
    await response.arrayBuffer();throw Error('Cloudflare rejected object upload ('+response.status+').');
  }
  throw Error('Cloudflare upload retries exhausted.');
}
console.log(`Uploading ${jobs.length} new media objects; ${Object.keys(checkpoint).length} already recorded.`);
async function run(){while(index<jobs.length){const job=jobs[index++];try{await upload(job);}catch(error){failures.push({url:job.url,error:error.message});}done++;if(done%100===0){save();console.log('Media uploaded',done,'/',jobs.length,'failures',failures.length);}}}
await Promise.all(Array.from({length:10},run));save();
fs.writeFileSync(path.join(root,'review/r2-upload.json'),JSON.stringify({completedAt:new Date().toISOString(),uploaded:Object.keys(checkpoint).length,attempted:jobs.length,failures},null,2));
console.log('Media upload complete:',done,'objects;',failures.length,'failures.');if(failures.length)process.exitCode=1;
