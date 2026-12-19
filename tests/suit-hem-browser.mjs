import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const allSuits=!!process.env.DRIFT_HEM_ALL;
const cycleIds=process.env.DRIFT_HEM_CYCLES?.split(',').map(Number),cycleTimes=process.env.DRIFT_HEM_TIMES?.split(',').map(Number);
const catalogue=JSON.parse(fs.readFileSync('public/data/catalogue.json','utf8'));
const representatives=catalogue.items.filter(x=>x.category==='suits').map(item=>({id:item.id,token:catalogue.tokens.find(t=>t.equipmentIds.includes(item.id))?.id})).filter(x=>x.token);
const base=process.env.DRIFT_TEST_URL||'http://127.0.0.1:5174',live=base.startsWith('https:'),quick=!!process.env.DRIFT_HEM_QUICK;
const out=process.env.DRIFT_HEM_REVIEW_DIR||'review/suit-hem',prefix=live?'live':'local';
const ids=process.env.DRIFT_HEM_IDS?process.env.DRIFT_HEM_IDS.split(',').map(Number):allSuits?[129,...representatives.map(x=>x.token)]:quick?[129]:[129,148,2470,1105,1370,781];
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});page.setDefaultTimeout(120000);page.setDefaultNavigationTimeout(120000);
const checkpoint=process.env.DRIFT_HEM_RESUME?JSON.parse(fs.readFileSync(out+'/'+prefix+'-browser.json','utf8')):null;
if(checkpoint)assert.equal(checkpoint.origin,base);
const errors=checkpoint?.errors||[],failed=checkpoint?.failed||[],checks=checkpoint?.checks||[];
page.on('pageerror',error=>errors.push(error.message));page.on('response',r=>{if(r.status()>=400)failed.push({url:r.url(),status:r.status()});});
const inspect=()=>page.evaluate(()=>window.__driftStage?.());
const checkContacts=state=>{if(!process.env.DRIFT_CONTACT_CHECK||live)return;for(const rig of state.rig.rigs){assert(rig.contacts);for(const part of rig.contacts.parts)assert.deepEqual(part.unresolved,[],part.id+' contact');for(const grip of Object.values(rig.grips))assert(grip.error<.003);if(rig.grips.support)assert(rig.grips.support.point[1]<rig.landmarks.head[1]-.1);}};
const save=passed=>fs.writeFileSync(out+'/'+prefix+'-browser.json',JSON.stringify({passed,origin:base,verifiedAt:new Date().toISOString(),checks,errors,failed},null,2));
async function goto(id){
 if(page.url().startsWith(base))await page.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new Event('drift:navigate'));scrollTo(0,0);},'/drifters/'+id);
 else await page.goto(base+'/drifters/'+id,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Drifter #'+String(id).padStart(4,'0')+'.',exact:false}).waitFor();await page.locator('.model-host[data-ready="true"]').waitFor();
}
try{
 for(const id of ids){
  if(checks.some(c=>c.id===id))continue;
  const cycleReview=cycleIds?cycleIds.includes(id):allSuits?[129,1370,1,128,5,38].includes(id):id===129&&!quick;
  await goto(id);const standing=await inspect(),host=page.locator('.model-host'),frames=[];
  if(live)assert.equal(await page.locator('script[type="module"][src^="/assets/"]').getAttribute('src'),fs.readFileSync('dist/index.html','utf8').match(/src="([^"]+\.js)"/)[1]);
  else {
   assert(standing);checkContacts(standing);const rig=standing.rig.rigs[0];assert(rig.gait.hem<.9);
   assert.equal(rig.gait.natural,true);assert.notEqual(rig.gait.fit,'unreviewed');
   assert.equal(rig.hem.enabled,true);assert(rig.hem.rotation.every(v=>Math.abs(v)<1e-10));
   if(allSuits&&id!==129)assert(Object.hasOwn(rig.anchors,representatives.find(x=>x.token===id).id),'The intended suit must actually be assembled');
  }
  await host.focus();await host.press('+');if(!allSuits||cycleReview)await host.screenshot({path:out+'/'+prefix+'-'+id+'-standing.png'});
  await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(live?950:250);await page.getByRole('button',{name:'Pause',exact:true}).click();
  if(!live){
   const views=cycleReview?[['front',3],['side',10]]:[['walk',0]];
   for(const [angle,turns]of views){
    await host.focus();for(let i=0;i<Math.abs(turns);i++)await host.press(turns<0?'ArrowLeft':'ArrowRight');
    for(const [index,time]of (cycleReview?(cycleTimes||[0,.12,.24,.36,.48,.6,.72,.84,.96,1.08]):[.24,.84]).entries()){
     await page.evaluate(t=>window.__driftStage.seek(t),time);await page.waitForTimeout(100);const state=await inspect();
     checkContacts(state);assert.equal(state.mode,'walk');assert.equal(state.playing,false);
     assert(state.rig.rigs[0].hem.rotation.some(v=>Math.abs(v)>.0001),'Walking cloth must have secondary motion');
     for(const grip of Object.values(state.rig.rigs[0].grips))assert(grip.error<.003);
     for(const point of Object.values(state.rig.rigs[0].landmarks))assert(point.every(Number.isFinite));
     frames.push({angle,time,state});
     if(cycleReview||id===129||index===1)await host.screenshot({path:out+'/'+prefix+'-'+id+'-'+angle+'-'+index+'.png'});
    }
   }
  }else await host.screenshot({path:out+'/live-'+id+'-walk.png'});
  await page.getByRole('button',{name:'Idle',exact:true}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();
  if(!live)checkContacts(await inspect());
  await page.getByRole('button',{name:'Standing',exact:true}).click();await page.getByRole('button',{name:'Reset view',exact:true}).click();
  if(!live)assert((await inspect()).rig.rigs[0].hem.rotation.every(v=>Math.abs(v)<1e-10));
  checks.push({id,standing,frames});save(false);console.log('PASS suit hem, gait, grips and controls',id);
 }
 const mobileId=Number(process.env.DRIFT_HEM_MOBILE_ID||129);
 await page.setViewportSize({width:390,height:844});await goto(mobileId);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('button',{name:'Walk',exact:true}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.screenshot({path:out+'/'+prefix+'-'+mobileId+'-mobile.png',fullPage:true});
 await page.getByRole('tab',{name:'Original',exact:true}).click();assert(await page.locator('.original-panel').isVisible());
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);save(true);console.log('PASS continuous suit hem, clothed walking cycle, desktop and mobile.');
}catch(error){save(false);await page.screenshot({path:out+'/'+prefix+'-failure.png'}).catch(()=>{});console.log(JSON.stringify({errors,failed,state:await inspect().catch(()=>null)}));throw error;}
finally{await browser.close();}
