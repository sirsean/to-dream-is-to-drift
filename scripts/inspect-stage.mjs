import {chromium}from'playwright';
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100}});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
for(const id of [42,1370,2470]){
  await page.goto('http://127.0.0.1:5174/drifters/'+id);await page.locator('.model-host[data-ready="true"]').waitFor({timeout:120000});await page.waitForTimeout(2500);
  console.log(id,'standing',JSON.stringify(await page.evaluate(()=>window.__driftStage?.())));
  await page.getByRole('button',{name:'Walk',exact:true}).click();await page.waitForTimeout(1500);await page.getByRole('button',{name:'Pause',exact:true}).click();await page.waitForTimeout(500);
  console.log(id,'walk',JSON.stringify(await page.evaluate(()=>window.__driftStage?.())));
  await page.screenshot({path:`review/browser/inspect-${id}.png`,fullPage:false});
}
await browser.close();
