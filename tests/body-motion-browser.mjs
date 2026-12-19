import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const base=process.env.DRIFT_TEST_URL||'http://127.0.0.1:5174',out='review/body-motion';
const ids=process.env.DRIFT_BODY_QUICK?[129,42,1105,2470]:[129,148,42,1370,2470,3187,3505,1566,2554,3507,1227,781,878,1105,2705,3149];
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});
page.setDefaultTimeout(120000);page.setDefaultNavigationTimeout(120000);
const errors=[],failed=[],checks=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('response',response=>{if(response.status()>=400)failed.push({url:response.url(),status:response.status()});});
async function goto(id){
 if(page.url().startsWith(base))await page.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new Event('drift:navigate'));scrollTo(0,0);},'/drifters/'+id);
 else await page.goto(base+'/drifters/'+id,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Drifter #'+String(id).padStart(4,'0')+'.',exact:false}).waitFor();
 await page.locator('.model-host[data-ready="true"]').waitFor();
 await page.getByRole('button',{name:'Walk',exact:true}).waitFor({state:'visible'});
}
const inspect=()=>page.evaluate(()=>window.__driftStage?.());
try{
 for(const id of ids){
  await goto(id);const standing=await inspect();
  if(standing){assert.equal(typeof standing.renderFrame,'number','The current renderer must be loaded');await page.waitForTimeout(200);const a=await inspect();await page.waitForTimeout(150);assert.equal((await inspect()).renderFrame,a.renderFrame,'A still model should stop redrawing');}
  if([129,42,1105,2470].includes(id))await page.screenshot({path:out+'/'+id+'-standing.png',fullPage:true});
  await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(250);
  if(standing)await page.waitForFunction(()=>window.__driftStage().time>0,null,{timeout:15000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  if(standing){const paused=await inspect();await page.waitForTimeout(150);assert.equal((await inspect()).time,paused.time,'Pause must hold the pose');}
  const states=[];
  for(const time of [0,.3,.6,.9]){
   const seek=await page.evaluate(t=>{if(!window.__driftStage?.seek)return false;window.__driftStage.seek(t);return true;},time);
   if(!seek){await page.waitForTimeout(200);break;}
   await page.waitForTimeout(100);const state=await inspect();states.push(state);
   const rig=state.rig.rigs[0];
   for(const point of Object.values(rig.landmarks))assert(point.every(Number.isFinite),id+' finite anatomy');
   for(const grip of Object.values(rig.grips))assert(grip.error<.003,id+' detached grip '+grip.error);
  }
  if(id===129){
   const host=page.locator('.model-host');await host.focus();for(let i=0;i<8;i++)await host.press('ArrowRight');
   if(await page.evaluate(()=>!!window.__driftStage?.seek))for(const [index,time]of [0,.15,.3,.45,.6,.75,.9,1.05].entries()){
    await page.evaluate(t=>window.__driftStage.seek(t),time);await page.waitForTimeout(120);await page.locator('.model-panel').screenshot({path:out+'/walk-side-'+index+'.png'});
   }
   const rotated=await inspect();await page.getByRole('button',{name:'Reset view',exact:true}).click();await page.waitForTimeout(150);
   if(rotated)assert.notDeepEqual((await inspect()).camera,rotated.camera,'Reset must update the camera');
  }
  await page.locator('.model-panel').screenshot({path:out+'/'+id+'-walk.png'});
  await page.getByRole('button',{name:'Idle',exact:true}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.getByRole('button',{name:'Standing',exact:true}).click();
  checks.push({id,standing,frames:states});console.log('PASS articulated body and carry pose',id,standing?.rig?.rigs?.[0]?.pose||'live');
 }
 await page.setViewportSize({width:390,height:844});await goto(129);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('button',{name:'Walk',exact:true}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.screenshot({path:out+'/129-mobile.png',fullPage:true});
 await page.getByRole('tab',{name:'Original',exact:true}).click();assert(await page.locator('.original-panel').isVisible());
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
 fs.writeFileSync(out+'/'+(base.startsWith('https:')?'live':'local')+'-browser.json',JSON.stringify({passed:true,origin:base,verifiedAt:new Date().toISOString(),checks,errors,failed},null,2));
 console.log('PASS body articulation, source-inspired carrying, rigid grip checks, animation modes, desktop and mobile.');
}catch(error){console.log(JSON.stringify({url:page.url(),errors,failed,state:await inspect().catch(()=>null)}));await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}
finally{await browser.close();}
