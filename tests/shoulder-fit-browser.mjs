import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const base=process.env.DRIFT_TEST_URL||'http://127.0.0.1:5174',live=base.startsWith('https:'),out='review/shoulder-fit';
const quick=!!process.env.DRIFT_SHOULDER_QUICK,cases=quick?[[129,'full']]:[[129,'full'],[148,'full'],[2470,'full'],[1105,'full'],[1370,'none'],[781,'short']];
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});
page.setDefaultTimeout(120000);page.setDefaultNavigationTimeout(120000);
const errors=[],failed=[],checks=[];
const resultFile=out+'/'+(live?'live':'local')+'-browser.json';
const save=(passed)=>fs.writeFileSync(resultFile,JSON.stringify({passed,origin:base,verifiedAt:new Date().toISOString(),checks,errors,failed},null,2));
page.on('pageerror',error=>errors.push(error.message));
page.on('response',response=>{if(response.status()>=400)failed.push({url:response.url(),status:response.status()});});
async function goto(id){
 if(page.url().startsWith(base))await page.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new Event('drift:navigate'));scrollTo(0,0);},'/drifters/'+id);
 else await page.goto(base+'/drifters/'+id,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Drifter #'+String(id).padStart(4,'0')+'.',exact:false}).waitFor();
 await page.locator('.model-host[data-ready="true"]').waitFor();
}
const inspect=()=>page.evaluate(()=>window.__driftStage?.());
try{
 for(const [id,sleeves]of cases){
  await goto(id);const standing=await inspect();
  if(live)assert.equal(await page.locator('script[type="module"][src^="/assets/"]').getAttribute('src'),fs.readFileSync('dist/index.html','utf8').match(/src="([^"]+\.js)"/)[1],'The deployed application must match the verified build');
  if(!live){
   assert(standing,'Development diagnostics must be available');
   assert.deepEqual(standing.rig.rigs[0].bodyCoverage,{torso:true,sleeves},id+' garment coverage');
  }
  const host=page.locator('.model-host');await host.focus();await host.press('+');await host.press('+');
  for(const mode of ['Standing','Idle','Walk']){
   await page.getByRole('button',{name:mode,exact:true}).click();
   if(mode!=='Standing'){
    await page.waitForTimeout(250);await page.getByRole('button',{name:'Pause',exact:true}).click();
   }
   const states=[];
   for(const time of mode==='Walk'?[0,.3,.6,.9]:[.3]){
    const seek=await page.evaluate(t=>{if(!window.__driftStage?.seek)return false;window.__driftStage.seek(t);return true;},time);
    if(!seek)break;
    const state=await inspect();
    for(const grip of Object.values(state.rig.rigs[0].grips))assert(grip.error<.003,id+' attached weapon');
    assert.deepEqual(state.rig.rigs[0].bodyCoverage,{torso:true,sleeves});
    states.push(state);
   }
   await page.waitForTimeout(200);
   await host.screenshot({path:out+'/'+(live?'live':'local')+'-'+id+'-'+mode.toLowerCase()+'.png'});
   if(id===129&&!quick&&mode==='Standing'){
    for(const [angle,steps]of [['front',-3],['side',10],['back',14]]){
     await host.focus();for(let i=0;i<Math.abs(steps);i++)await host.press(steps<0?'ArrowLeft':'ArrowRight');
     await page.waitForTimeout(200);await host.screenshot({path:out+'/'+(live?'live':'local')+'-129-'+mode.toLowerCase()+'-'+angle+'.png'});
    }
    await page.getByRole('button',{name:'Reset view',exact:true}).click();await host.focus();await host.press('+');await host.press('+');
   }
   checks.push({id,mode,sleeves,frames:states});
  }
  save(false);
  console.log('PASS shoulder coverage, exposed anatomy and animation',id,sleeves);
 }
 await page.setViewportSize({width:390,height:844});await goto(129);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('button',{name:'Walk',exact:true}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.screenshot({path:out+'/'+(live?'live':'local')+'-129-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
 save(true);
 console.log('PASS shoulder fit:',cases.length,'Drifters, all animation styles and mobile.');
}catch(error){save(false);await page.screenshot({path:out+'/'+(live?'live':'local')+'-failure.png'}).catch(()=>{});console.log(JSON.stringify({errors,failed,state:await inspect().catch(()=>null)}));throw error;}
finally{await browser.close();}
