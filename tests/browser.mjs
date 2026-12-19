import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const base=process.env.DRIFT_TEST_URL||'http://127.0.0.1:5174';
const out='review/browser';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});
const errors=[],failed=[],models=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('response',response=>{if(response.status()>=400&&!response.url().includes('/api/ownership'))failed.push({url:response.url(),status:response.status()});});
page.on('request',request=>{if(request.url().endsWith('.glb'))models.push(request.url());});
const goto=url=>page.goto(url,{waitUntil:'domcontentloaded'});
try {
  await goto(base);await page.locator('.equipment-card').first().waitFor();await page.waitForTimeout(1200);
  assert.equal(models.length,0,'Catalogue must not request 3D models');
  await page.screenshot({path:out+'/equipment-desktop.png',fullPage:false});
  await page.locator('.category-list').getByRole('link',{name:/Weapons & tools/}).click();assert.match(page.url(),/category=weapons-tools/);
  assert(await page.locator('.equipment-card').count()>0);
  await goto(base+'/?q=astromask');await page.getByRole('link',{name:/Astromask/}).click();
  await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});
  assert.equal(await page.locator('.model-host canvas').count(),1);
  await page.screenshot({path:out+'/astromask-desktop.png',fullPage:true});
  await page.getByRole('button',{name:/Enlarge Astromask original/}).click();await page.locator('dialog[open]').waitFor();await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});
  await page.getByRole('link',{name:/Drifters carrying this/}).click();await page.locator('.drifter-card').first().waitFor();assert.match(page.url(),/equipment=/);
  await goto(base+'/drifters?q=0042');await page.locator('.drifter-card').first().waitFor();assert.equal(await page.locator('.drifter-card').count(),1);assert.match(await page.locator('.drifter-card h2').innerText(),/0042/);
  await page.locator('.drifter-card').click();await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});
  await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(400);await page.getByRole('button',{name:'Pause',exact:true}).click();
  const state=await page.evaluate(()=>window.__driftStage?.());if(state){assert.equal(state.mode,'walk');assert.equal(state.playing,false);assert(state.rig.rigs[0].skinnedMeshes>0);}
  await page.screenshot({path:out+'/drifter-42-desktop.png',fullPage:true});
  const checks=[];
  if(!process.env.DRIFT_QUICK)for(const id of [1370,2470,3187,3505,1566,2554,3507]){
    await goto(base+'/drifters/'+id);await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});await page.getByRole('button',{name:'Idle',exact:true}).click();await page.waitForTimeout(150);await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(150);const state=await page.evaluate(()=>window.__driftStage?.());checks.push({id,ready:true,rig:state?.rig});
  }
  await goto(base+'/drifters');await page.locator('.drifter-card').first().waitFor();
  await page.getByLabel('Astromask',{exact:false}).first().check();assert.match(page.url(),/trait.Headgear=Astromask/);assert(await page.locator('.drifter-card').count()>0);
  await page.screenshot({path:out+'/drifters-filtered-desktop.png',fullPage:false});
  await page.setViewportSize({width:390,height:844});
  await goto(base);await page.locator('.equipment-card').first().waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:out+'/equipment-mobile.png',fullPage:true});
  await page.getByRole('button',{name:'Categories',exact:true}).click();await page.locator('.category-list').getByRole('link',{name:/Backpacks/}).click();assert.match(page.url(),/category=backpacks/);
  await goto(base+'/drifters/2470');await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:out+'/drifter-2470-mobile.png',fullPage:true});
  await page.getByRole('tab',{name:'Original',exact:true}).click();assert(await page.locator('.original-panel').isVisible());await page.getByRole('tab',{name:'3D view',exact:true}).click();
  await goto(base+'/equipment/no-such-item');await page.getByRole('heading',{name:'No entry here.'}).waitFor();
  assert.equal(models.some(url=>/lod1/i.test(url)),false,'No LOD1 model request');
  const imported=JSON.parse(fs.readFileSync('public/data/runtime/collection.json','utf8'));const lod0=new Set(imported.flatMap(i=>[...i.models,...(i.modelVariants||[]).flatMap(v=>v.models)]));
  const portraits=JSON.parse(fs.readFileSync('public/data/runtime/portrait-bindings.json','utf8'));Object.values(portraits.portraits).forEach(p=>p.models.forEach(url=>lod0.add(url)));
  const registry=JSON.parse(fs.readFileSync('public/data/runtime/trait-coverage.json','utf8'));registry.scrawls.effects.forEach(e=>e.models.forEach(url=>lod0.add(url)));
  assert(models.every(url=>lod0.has(new URL(url).pathname)),'Only approved LOD0 inventory loaded');
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({passed:true,origin:base,verifiedAt:new Date().toISOString(),checks,modelRequests:models.length,errors,failed},null,2));console.log('PASS desktop/mobile navigation, filtering, image expansion, LOD0 rendering, animation and representative assemblies.');
} catch(error) {
  console.log('Browser failure details',JSON.stringify({url:page.url(),errors,failed,state:await page.evaluate(()=>window.__driftStage?.()).catch(()=>null),modelMessage:await page.locator('.model-message').textContent().catch(()=>null)}));
  await page.screenshot({path:out+'/failure.png',fullPage:false}).catch(()=>{});throw error;
} finally {await browser.close();}
