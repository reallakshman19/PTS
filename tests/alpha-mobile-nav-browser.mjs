import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';

const {server,port}=await startStaticServer();
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{})});
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const menu=page.locator('#mobile-module-trigger');
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');
 await selectBrowserModule(page,'Settings');
 await page.locator('[data-setting-field="showAdvanced3d"]').selectOption('true');
 await page.locator('[data-module="3D Stress & Network"]').waitFor({state:'attached'});
 for(const name of ['Reports','3D Stress & Network','2D Bundle Calc','Section Designer','Pipe Span','PipeSpec DB','Settings']){
  await selectBrowserModule(page,name);
  await page.waitForFunction(n=>document.querySelector('.app-shell')?.dataset.activeModule===n&&document.querySelector('#mobile-module-trigger')?.getAttribute('aria-expanded')==='false',name);
  assert.ok(await menu.isVisible(),name+' active module trigger');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' document overflow');
  assert.equal(await page.locator('.module-nav-row').isVisible(),false,name+' closes menu');
  if(name!=='PipeSpec DB')assert.ok(await page.locator('#mobile-alpha-preview').isVisible(),name+' preview indication');
 }
 await menu.click();assert.ok(await page.locator('[data-module="Reports"]').isVisible());
 await page.keyboard.press('Escape');assert.equal(await menu.getAttribute('aria-expanded'),'false');
 await page.setViewportSize({width:1024,height:768});
 assert.ok(await page.locator('[data-module="Settings"]').isVisible());
 assert.deepEqual(errors,[]);
 console.log('PASS seven mobile modules, current-module navigation, Escape, desktop resize and preview status');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
