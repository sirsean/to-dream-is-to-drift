import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {refreshSnapshot,refreshTransfers} from '../worker/ownership';
const root=fileURLToPath(new URL('../',import.meta.url)),file=path.join(root,'.local/ownership.json');
const storage={
  async get(){if(!fs.existsSync(file))return null;return {etag:'local',json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))};},
  async put(_key:string,value:string){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,value);return {etag:'local'};}
};
console.log('Verifying collection ownership against Ethereum…');
try{const update=process.argv.includes('--incremental')?refreshTransfers:refreshSnapshot;const result=await update({MEDIA:storage as any,ETHEREUM_RPC_URL:process.env.ETHEREUM_RPC_URL});console.log(JSON.stringify({verifiedTokens:Object.keys(result.owners).length,block:result.blockNumber,indexedAt:result.indexedAt,strategy:process.argv.includes('--incremental')?'finalized-transfers':'full-owner-verification'}));}
catch(error){console.error('Ownership bootstrap failed:',error instanceof Error?error.message.split('\n')[0]:'RPC unavailable');process.exitCode=1;}
