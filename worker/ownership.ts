import { createPublicClient, fallback, getAddress, http, isAddress, parseAbi } from 'viem';
import { mainnet } from 'viem/chains';
import { normalize } from 'viem/ens';
import tokenIds from './token-ids.json';

export const CONTRACT='0xe3b399aab015d2c0d787ecad40410d88f4f4ca50' as const;
const abi=parseAbi(['function ownerOf(uint256) view returns (address)','function balanceOf(address) view returns (uint256)','function tokenOfOwnerByIndex(address,uint256) view returns (uint256)','function supportsInterface(bytes4) view returns (bool)']);
export type Snapshot={schemaVersion:1;blockNumber:string;indexedAt:string;owners:Record<string,string>};
export type OwnerResult={address:string;ensName:string|null;tokenIds:number[];source:string;indexedAt:string;blockNumber:string|null;complete:boolean;stale:boolean};
export type OwnerEnv={OPENSEA_API_KEY?:string;ETHEREUM_RPC_URL?:string;MEDIA:R2Bucket};
const known=new Set(tokenIds);
export function validateSnapshot(value:unknown):Snapshot|null {
  if(!value||typeof value!=='object')return null;
  const candidate=value as Partial<Snapshot>;
  if(candidate.schemaVersion!==1||typeof candidate.blockNumber!=='string'||!/^\d+$/.test(candidate.blockNumber)||typeof candidate.indexedAt!=='string'||!Number.isFinite(Date.parse(candidate.indexedAt))||Date.parse(candidate.indexedAt)>Date.now()+300000||!candidate.owners||typeof candidate.owners!=='object')return null;
  const entries=Object.entries(candidate.owners);
  if(entries.length!==tokenIds.length||entries.some(([id,owner])=>String(Number(id))!==id||!known.has(Number(id))||typeof owner!=='string'||!isAddress(owner,{strict:false})))return null;
  return candidate as Snapshot;
}
async function readSnapshot(env:OwnerEnv){
  const object=await env.MEDIA.get('state/ownership.json');
  if(!object)return {snapshot:null,etag:null};
  try{return {snapshot:validateSnapshot(await object.json()),etag:object.etag};}catch{return {snapshot:null,etag:object.etag};}
}
export class OwnershipError extends Error { constructor(message:string,public status=503){super(message);} }
export function ownerInput(input:string) {
  const value=input.trim();
  if(!value||value.length>128)throw new OwnershipError('Enter a wallet address or ENS name.',400);
  if(value.startsWith('0x')){if(!isAddress(value,{strict:false})||/^0x0{40}$/i.test(value))throw new OwnershipError('That wallet address is incomplete or invalid.',400);return {address:getAddress(value.toLowerCase()),ensName:null};}
  if(!value.includes('.')||/\s|[/?#:@]/.test(value))throw new OwnershipError('Enter a wallet address or an ENS name, such as name.eth.',400);
  try{return {address:null,ensName:normalize(value)};}catch{throw new OwnershipError('That ENS name is invalid.',400);}
}
export function rpcClient(env:Pick<OwnerEnv,'ETHEREUM_RPC_URL'>) {
  const urls=env.ETHEREUM_RPC_URL?.trim()?[env.ETHEREUM_RPC_URL.trim()]:['https://ethereum-rpc.publicnode.com','https://eth.drpc.org'];
  return createPublicClient({chain:mainnet,transport:fallback(urls.map(url=>http(url,{timeout:12000,retryCount:1})),{retryCount:0})});
}
export function holdingsFromSnapshot(snapshot:Snapshot,address:string,ensName:string|null):OwnerResult {
  return {address,ensName,tokenIds:Object.entries(snapshot.owners).filter(([,owner])=>owner.toLowerCase()===address.toLowerCase()).map(([id])=>Number(id)).sort((a,b)=>a-b),source:'rpc-snapshot',indexedAt:snapshot.indexedAt,blockNumber:snapshot.blockNumber,complete:true,stale:Date.now()-Date.parse(snapshot.indexedAt)>35*60*1000};
}
let refreshing:Promise<Snapshot>|undefined;
async function saveSnapshot(env:OwnerEnv,snapshot:Snapshot):Promise<Snapshot> {
  const previous=await readSnapshot(env);
  if(previous.snapshot&&BigInt(previous.snapshot.blockNumber)>=BigInt(snapshot.blockNumber))return previous.snapshot;
  const saved=await env.MEDIA.put('state/ownership.json',JSON.stringify(snapshot),{httpMetadata:{contentType:'application/json'},onlyIf:previous.etag?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'}});
  if(!saved){const concurrent=await readSnapshot(env);if(concurrent.snapshot&&BigInt(concurrent.snapshot.blockNumber)>=BigInt(snapshot.blockNumber))return concurrent.snapshot;throw new OwnershipError('The ownership refresh conflicted with another update.');}
  return snapshot;
}
export async function refreshSnapshot(env:OwnerEnv):Promise<Snapshot> {
  if(refreshing)return refreshing;
  refreshing=(async()=>{
    const client=rpcClient(env),block=await client.getBlock({blockTag:'finalized'}),owners:Record<string,string>={};
    if(!block.number)throw new OwnershipError('The ownership block is unavailable.');
    const chunks:number[][]=[];for(let i=0;i<tokenIds.length;i+=175)chunks.push(tokenIds.slice(i,i+175));
    // Bounded sequential chunks stay below Workers' request limits and provider
    // payload limits. A failed or reverted read prevents publishing any snapshot.
    for(const chunk of chunks){
      const values=await client.multicall({blockNumber:block.number,allowFailure:false,batchSize:40000,contracts:chunk.map(id=>({address:CONTRACT,abi,functionName:'ownerOf' as const,args:[BigInt(id)]}))});
      for(let index=0;index<chunk.length;index++){const owner=values[index];if(typeof owner!=='string'||!isAddress(owner))throw new OwnershipError('An ownership record could not be verified.');owners[String(chunk[index])]=owner;}
    }
    if(Object.keys(owners).length!==tokenIds.length)throw new OwnershipError('The ownership refresh was incomplete.');
    const snapshot:Snapshot={schemaVersion:1,blockNumber:block.number.toString(),indexedAt:new Date().toISOString(),owners};
    return saveSnapshot(env,snapshot);
  })().finally(()=>{refreshing=undefined;});
  return refreshing;
}
const TRANSFER='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export function applyTransfers(snapshot:Snapshot,logs:{address:string;topics:string[];removed?:boolean;blockNumber:string;logIndex:string}[],blockNumber:string,indexedAt:string):Snapshot {
  const owners={...snapshot.owners};
  const ordered=[...logs].sort((a,b)=>Number(BigInt(a.blockNumber)-BigInt(b.blockNumber))||Number(BigInt(a.logIndex)-BigInt(b.logIndex)));
  for(const log of ordered){
    if(log.removed||log.address.toLowerCase()!==CONTRACT||log.topics.length!==4||log.topics[0].toLowerCase()!==TRANSFER||log.topics.slice(1).some(t=>!/^0x[0-9a-f]{64}$/i.test(t)))throw new OwnershipError('A transfer record could not be verified.');
    if(BigInt(log.blockNumber)<=BigInt(snapshot.blockNumber)||BigInt(log.blockNumber)>BigInt(blockNumber))throw new OwnershipError('A transfer was outside the requested block range.');
    const id=Number(BigInt(log.topics[3])),from='0x'+log.topics[1].slice(-40),to='0x'+log.topics[2].slice(-40);
    if(!known.has(id))throw new OwnershipError('The collection has changed. Refresh the catalogue before updating ownership.');
    if(owners[String(id)].toLowerCase()!==from.toLowerCase())throw new OwnershipError('A transfer does not match the previous ownership record.');
    owners[String(id)]=to;
  }
  return {schemaVersion:1,owners,blockNumber,indexedAt};
}
async function rawRpc(env:OwnerEnv,method:string,params:unknown[]):Promise<any> {
  const endpoints=env.ETHEREUM_RPC_URL?.trim()?[env.ETHEREUM_RPC_URL.trim()]:['https://ethereum-rpc.publicnode.com','https://eth.drpc.org'];
  for(const endpoint of endpoints){try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000)});if(!response.ok)continue;const value=await response.json() as {result?:unknown;error?:unknown};if(value.error||value.result===undefined)continue;return value.result;}catch{/* Try the next configured public provider. */}}
  throw new OwnershipError('Ethereum data is temporarily unavailable.');
}
export async function refreshTransfers(env:OwnerEnv):Promise<Snapshot> {
  const saved=await readSnapshot(env);if(!saved.snapshot)throw new OwnershipError('A verified ownership bootstrap is required.');
  const head=await rawRpc(env,'eth_getBlockByNumber',['finalized',false]);
  if(!head?.number||!head?.timestamp)throw new OwnershipError('The finalized block is unavailable.');
  const current=BigInt(saved.snapshot.blockNumber),latest=BigInt(head.number);
  if(latest<=current)return saved.snapshot;
  // Backfill at most 5,000 finalized blocks in one invocation. Each atomic
  // checkpoint retains its block timestamp, so old backfills stay marked stale.
  const end=latest-current>5000n?current+5000n:latest;
  const hex=(n:bigint)=>'0x'+n.toString(16);
  const logs=await rawRpc(env,'eth_getLogs',[{address:CONTRACT,fromBlock:hex(current+1n),toBlock:hex(end),topics:[TRANSFER]}]);
  if(!Array.isArray(logs))throw new OwnershipError('The transfer response was incomplete.');
  const block=end===latest?head:await rawRpc(env,'eth_getBlockByNumber',[hex(end),false]);
  const snapshot=applyTransfers(saved.snapshot,logs,end.toString(),new Date(Number(BigInt(block.timestamp))*1000).toISOString());
  return saveSnapshot(env,snapshot);
}
async function enumerableHoldings(env:OwnerEnv,address:`0x${string}`,ensName:string|null):Promise<OwnerResult|null> {
  const client=rpcClient(env);
  const block=await client.getBlockNumber();
  const enumerable=await client.readContract({address:CONTRACT,abi,functionName:'supportsInterface',args:['0x780e9d63'],blockNumber:block});
  if(!enumerable)return null;
  const count=Number(await client.readContract({address:CONTRACT,abi,functionName:'balanceOf',args:[address],blockNumber:block}));
  if(count>tokenIds.length)throw new OwnershipError('The ownership response could not be verified.');
  const result:number[]=[];
  for(let start=0;start<count;start+=175){
    const batch=Array.from({length:Math.min(175,count-start)},(_,index)=>start+index);
    const values=await client.multicall({blockNumber:block,allowFailure:false,batchSize:40000,contracts:batch.map(index=>({address:CONTRACT,abi,functionName:'tokenOfOwnerByIndex' as const,args:[address,BigInt(index)]}))});
    const ids=values.map(Number);
    if(ids.some(id=>!known.has(id)))throw new OwnershipError('The contract returned an unverified token.');
    const verified=await client.multicall({blockNumber:block,allowFailure:false,batchSize:40000,contracts:ids.map(id=>({address:CONTRACT,abi,functionName:'ownerOf' as const,args:[BigInt(id)]}))});
    if(verified.some(owner=>String(owner).toLowerCase()!==address.toLowerCase()))throw new OwnershipError('The contract returned inconsistent ownership.');
    result.push(...ids);
  }
  if(new Set(result).size!==count)throw new OwnershipError('The ownership response contained duplicate tokens.');
  return {address,ensName,tokenIds:result.sort((a,b)=>a-b),source:'rpc-enumeration',indexedAt:new Date().toISOString(),blockNumber:block.toString(),complete:true,stale:false};
}
export async function openSeaHoldings(env:OwnerEnv,address:string,ensName:string|null,fetcher:typeof fetch=fetch):Promise<OwnerResult> {
  if(!env.OPENSEA_API_KEY?.trim())throw new OwnershipError('Ownership is temporarily unavailable. Try again shortly.');
  const ids=new Set<number>(),cursors=new Set<string>();let cursor='';
  for(let page=0;page<24;page++){
    const url=new URL(`https://api.opensea.io/api/v2/chain/ethereum/account/${address}/nfts`);
    url.searchParams.set('collection','fringe-drifters');url.searchParams.set('include_auto_hidden','true');url.searchParams.set('limit','200');if(cursor)url.searchParams.set('next',cursor);
    const response=await fetcher(url,{headers:{accept:'application/json','x-api-key':env.OPENSEA_API_KEY},signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new OwnershipError(response.status===429?'The ownership service is busy. Try again shortly.':'Ownership is temporarily unavailable. Try again shortly.');
    const value=await response.json() as {nfts?:{contract:string;identifier:string}[];next?:string|null};
    if(!Array.isArray(value.nfts))throw new OwnershipError('The ownership response was incomplete.');
    for(const nft of value.nfts)if(nft.contract?.toLowerCase()===CONTRACT&&/^\d+$/.test(nft.identifier)&&known.has(Number(nft.identifier)))ids.add(Number(nft.identifier));
    if(!value.next)return {address,ensName,tokenIds:[...ids].sort((a,b)=>a-b),source:'opensea',indexedAt:new Date().toISOString(),blockNumber:null,complete:false,stale:false};
    if(cursors.has(value.next))throw new OwnershipError('The ownership response repeated a page. Try again shortly.');cursors.add(value.next);cursor=value.next;
  }
  throw new OwnershipError('The ownership response was incomplete. Try again shortly.');
}
export async function getOwnership(env:OwnerEnv,input:string):Promise<OwnerResult> {
  const parsed=ownerInput(input);
  let address=parsed.address;
  if(!address){try{address=await rpcClient(env).getEnsAddress({name:parsed.ensName!});}catch{throw new OwnershipError('ENS lookup is temporarily unavailable. Try again shortly.');}if(!address)throw new OwnershipError('No Ethereum address is registered for that ENS name.',404);}
  try{const saved=await readSnapshot(env);if(saved.snapshot)return holdingsFromSnapshot(saved.snapshot,address,parsed.ensName);}catch{/* RPC can still provide a verified result if storage is unavailable. */}
  try{const result=await enumerableHoldings(env,address,parsed.ensName);if(result)return result;}catch{/* A complete snapshot or explicit partial fallback may still succeed. */}
  try{return holdingsFromSnapshot(await refreshSnapshot(env),address,parsed.ensName);}catch{if(env.OPENSEA_API_KEY?.trim())return openSeaHoldings(env,address,parsed.ensName);throw new OwnershipError('Ownership is temporarily unavailable. Try again shortly.');}
}
