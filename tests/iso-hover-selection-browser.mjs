/** Real mouse movement must restore a valid hover after guarded selection. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const server=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site')),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));const l=s=>page.locator(s).first();
 await page.goto('http://127.0.0.1:'+server.port+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);await selectBrowserModule(page,'3D Iso Draw');
 await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('4000');await l('[data-iso-add-leg]').click();await l('[data-iso-action="fit"]').click();
 const hit=()=>l('#iso3d-svg .iso-base-pipes > [data-seg-id="S1"] line').evaluate(e=>{const p=e.getPointAtLength(e.getTotalLength()*.5).matrixTransform(e.getScreenCTM());return{x:p.x,y:p.y};});
 await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const pt=await hit();await page.mouse.move(pt.x,pt.y);const tip=l('[data-iso-hover-tip]');await tip.waitFor();assert.match(await tip.innerText(),/S1 · PIPE/);
 await page.mouse.down();await tip.waitFor({state:'hidden'});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('#iso3d-svg [data-seg-id="S1"].is-selected'));
 assert.equal(await tip.isVisible(),false);const next=await hit();await page.mouse.move(next.x+2,next.y);await tip.waitFor();assert.match(await tip.innerText(),/S1 · PIPE/);assert.deepEqual(errors,[]);console.log('PASS actual hover hides on pointerdown and resumes on genuine movement');
}finally{await browser.close();server.server.close();}
