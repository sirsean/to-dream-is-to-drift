import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const base=process.env.DRIFT_TEST_URL||'http://127.0.0.1:5190';
const catalogue=JSON.parse(fs.readFileSync('public/data/catalogue.json'));
const equipment=catalogue.items.find(item=>item.id==='helmets-masks/shutters');
const runtime=JSON.parse(fs.readFileSync('public/data/runtime/collection.json')).find(item=>item.id===equipment.id);
const source=JSON.parse(fs.readFileSync('sources/shutters/export.json'));
assert.equal(runtime.version,'wearable-v03');
assert.equal(runtime.models.length,1);
assert.equal(runtime.triangles[0],source.triangles);
const expected=runtime.models[0];
const out='review/shutters';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']
});
const page=await browser.newPage({viewport:{width:1512,height:1100},deviceScaleFactor:1});
page.setDefaultNavigationTimeout(120000);
page.setDefaultTimeout(120000);
const errors=[],failed=[],requests=[],checked=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('response',response=>{if(response.status()>=400)failed.push({url:response.url(),status:response.status()});});
page.on('request',request=>{if(request.url().endsWith('.glb'))requests.push(new URL(request.url()).pathname);});
const goto=async path=>{
  requests.length=0;
  const link=page.locator('a[href="'+path+'"]');
  if(await link.count())await link.first().click();
  else await page.goto(base+path,{waitUntil:'domcontentloaded'});
  await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});
  assert(requests.includes(expected),path+' must load the printable mask');
  assert(!requests.includes('/media/f938c73c3170dd2e0c43b3ce.glb'),'The old Shutters model must not load');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');
};
try {
  await goto('/equipment/helmets-masks/shutters');
  const link=page.getByRole('link',{name:/Download 3MF ZIP/});
  assert.equal(await link.getAttribute('href'),equipment.printable.url);
  const downloadPromise=page.waitForEvent('download');await link.click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),equipment.printable.filename);
  const file=await download.path();
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),JSON.parse(fs.readFileSync(out+'/print-package.json')).sha256);
  assert.equal(await download.failure(),null);
  await page.screenshot({path:out+'/equipment-desktop.png',fullPage:true});
  const ids=process.env.DRIFT_SHUTTERS_QUICK?[129,148]:equipment.tokenIds;
  await page.getByRole('link',{name:/Drifters carrying this/}).click();
  await page.locator('.drifter-card').first().waitFor();
  assert.equal(await page.locator('.drifter-card').count(),18);
  for(const id of ids){
    await goto('/drifters/'+id);
    await page.getByRole('button',{name:'Idle',exact:true}).click();await page.waitForTimeout(90);
    await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(90);
    await page.getByRole('button',{name:'Pause',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Walk',exact:true}).getAttribute('aria-pressed'),'true');
    checked.push(id);
    if(id===148){await page.getByRole('button',{name:'Standing',exact:true}).click();await page.waitForTimeout(150);await page.screenshot({path:out+'/drifter-148-desktop.png',fullPage:true});}
    console.log('Printable Shutters assembled and animated on Drifter',id);
    await page.goBack();await page.locator('.drifter-card').first().waitFor();
  }
  await page.setViewportSize({width:390,height:844});
  await goto('/equipment/helmets-masks/shutters');
  assert(await link.isVisible());
  await page.screenshot({path:out+'/equipment-mobile.png',fullPage:true});
  await goto('/drifters/148');
  await page.screenshot({path:out+'/drifter-148-mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  const live=base.startsWith('https:');
  fs.writeFileSync(out+'/'+(live?'live':'local')+'-browser.json',JSON.stringify({
    passed:true,origin:base,verifiedAt:new Date().toISOString(),sharedModel:expected,
    drifters:checked,download:{filename:download.suggestedFilename(),sha256:JSON.parse(fs.readFileSync(out+'/print-package.json')).sha256},
    errors,failed
  },null,2));
  console.log('PASS shared printable model, animations, exact ZIP download, desktop and mobile.');
}catch(error){
  console.log(JSON.stringify({url:page.url(),errors,failed,requests}));
  await page.screenshot({path:out+'/failure.png',fullPage:false}).catch(()=>{});
  throw error;
}finally{await browser.close();}
