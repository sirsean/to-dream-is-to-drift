import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ownerInput,validateSnapshot,holdingsFromSnapshot,openSeaHoldings,applyTransfers,CONTRACT,type Snapshot} from '../worker/ownership';
const address='0x1111111111111111111111111111111111111111';
const ids=JSON.parse(fs.readFileSync('worker/token-ids.json','utf8')) as number[];
const valid:Snapshot={schemaVersion:1,blockNumber:'26263580',indexedAt:new Date().toISOString(),owners:Object.fromEntries(ids.map(id=>[String(id),address]))};
test('owner input accepts wallet and normalized ENS while rejecting unsafe or incomplete inputs',()=>{assert.equal(ownerInput(address).address,address);assert.equal(ownerInput('Vitalik.ETH').ensName,'vitalik.eth');for(const value of ['','0x123','http://bad.eth','foo bar.eth','not-an-owner'])assert.throws(()=>ownerInput(value));});
test('snapshot validation checks exact IDs, addresses, timestamps and schema',()=>{assert(validateSnapshot(valid));const wrong={...valid,owners:{...valid.owners}};delete wrong.owners['1'];wrong.owners['99999']=address;assert.equal(validateSnapshot(wrong),null);assert.equal(validateSnapshot({...valid,indexedAt:'not-a-date'}),null);assert.equal(validateSnapshot({...valid,owners:{...valid.owners,'1':'invalid'}}),null);assert.equal(validateSnapshot(null),null);});
test('complete holdings retain timestamp/block and stale state',()=>{assert.equal(holdingsFromSnapshot(valid,address,null).tokenIds.length,3507);assert.equal(holdingsFromSnapshot(valid,'0x2222222222222222222222222222222222222222',null).tokenIds.length,0);assert.equal(holdingsFromSnapshot({...valid,indexedAt:'2026-01-01T00:00:00Z'},address,null).stale,true);});
test('incremental updates apply finalized transfers and reject missing or foreign events',()=>{
  const to='0x2222222222222222222222222222222222222222',word=(value:string)=>'0x'+value.replace(/^0x/,'').padStart(64,'0');
  const event={address:CONTRACT,topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',word(address),word(to),word('2a')],blockNumber:'0x190c040',logIndex:'0x1'};
  const changed=applyTransfers(valid,[event],'26263620',new Date().toISOString());assert.equal(changed.owners['42'],to);assert.equal(valid.owners['42'],address);assert.throws(()=>applyTransfers(valid,[{...event,removed:true}],'26263620',new Date().toISOString()));assert.throws(()=>applyTransfers(valid,[{...event,topics:[event.topics[0],word(to),word(address),word('2a')]}],'26263620',new Date().toISOString()));
});
test('OpenSea pagination deduplicates and contract-filters; results remain explicitly partial',async()=>{
  let calls=0;const fetcher=(async()=>new Response(JSON.stringify(++calls===1?{nfts:[{contract:CONTRACT,identifier:'42'},{contract:'0xother',identifier:'1'}],next:'page-two'}:{nfts:[{contract:CONTRACT,identifier:'42'},{contract:CONTRACT,identifier:'43'}],next:null}),{headers:{'Content-Type':'application/json'}})) as typeof fetch;
  const result=await openSeaHoldings({OPENSEA_API_KEY:'test-fixture',MEDIA:{} as any},address,null,fetcher);assert.equal(calls,2);assert.deepEqual(result.tokenIds,[42,43]);assert.equal(result.complete,false);
});
test('OpenSea errors and repeated pages never become empty ownership results',async()=>{
  const env={OPENSEA_API_KEY:'test-fixture',MEDIA:{} as any};await assert.rejects(()=>openSeaHoldings(env,address,null,(async()=>new Response('{}',{status:429})) as typeof fetch));await assert.rejects(()=>openSeaHoldings(env,address,null,(async()=>new Response(JSON.stringify({nfts:[],next:'same'}))) as typeof fetch));
});
