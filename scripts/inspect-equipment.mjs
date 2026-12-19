import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const page=await browser.newPage({viewport:{width:1512,height:1100}});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,300));});page.on('requestfailed',r=>console.log('FAILED',r.url(),r.failure()?.errorText));
await page.goto('http://127.0.0.1:5174/equipment/helmets-masks/astromask',{waitUntil:'domcontentloaded'});await page.waitForTimeout(10000);
console.log('DETAIL',await page.evaluate(()=>({text:document.querySelector('.model-panel')?.textContent,state:window.__driftStage?.(),box:document.querySelector('.model-host')?.getBoundingClientRect().toJSON(),scrollY,viewport:[innerWidth,innerHeight]})));
await page.screenshot({path:'review/browser/inspect-equipment.png',fullPage:true});await browser.close();
