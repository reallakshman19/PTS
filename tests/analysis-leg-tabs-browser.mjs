import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule,selectAnalysisTool} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const evidence=process.env.ANALYSIS_SCREENSHOT_DIR??'analysis-screenshots';
await mkdir(evidence,{recursive:true});
const {server,port}=await startStaticServer(process.env.ANALYSIS_SITE_ROOT);
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
const results=[];
try {
 for(const viewport of [{width:1440,height:900},{width:1280,height:800},{width:390,height:844}]){
  const p=await browser.newPage({viewport,hasTouch:viewport.width<500});
  p.setDefaultTimeout(30000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const shot=n=>p.screenshot({path:path.join(evidence,`leg-tabs-${viewport.width}-${n}.png`)});
  try {
   await p.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1',{waitUntil:'domcontentloaded'});
   await selectBrowserModule(p,'2D Bundle Calc');await selectAnalysisTool(p,'simp');
   const tabs=p.getByRole('tablist',{name:'Route legs'}).getByRole('tab'),panel=p.locator('[data-simp-seg-id]:not([hidden])');
   const review=p.locator('details[data-n3-section="bundle-input-review-simp"]');
   assert.equal(await review.evaluate(x=>x.open),false);assert.equal(await tabs.count(),3);
   assert.equal(await tabs.first().getAttribute('aria-selected'),'true');assert.equal(await panel.count(),1);
   assert.match(await tabs.first().getAttribute('aria-label'),/Leg 1, \+X, 3\.048 m/);
   const viewportCanvas=p.locator('#canvas-simp-3d');
   await p.locator('#canvas-simp-3d[data-bundle-canvas-ready="true"]').waitFor();
   await viewportCanvas.scrollIntoViewIfNeeded();
   const physicalHeight=await viewportCanvas.evaluate(c=>c.getBoundingClientRect().height);
   if(viewport.width>=920)assert.ok(physicalHeight>=359,'physical desktop canvas must retain 360px at these viewports, actual '+physicalHeight);
   const pickId=await tabs.nth(2).getAttribute('data-simp-leg-tab');
   const pick=await viewportCanvas.evaluate((c,id)=>{const xy=JSON.parse(c.dataset.simpleLegPickPoints)[id],r=c.getBoundingClientRect();return {x:r.left+xy[0]*r.width/c.width,y:r.top+xy[1]*r.height/c.height};},pickId);
   if(viewport.width<500)await p.touchscreen.tap(pick.x,pick.y);else await p.mouse.click(pick.x,pick.y);
   await p.waitForFunction(id=>document.querySelector('[data-simp-leg-tab][aria-selected="true"]')?.dataset.simpLegTab===id,pickId);
   await p.waitForFunction(id=>document.querySelector('#canvas-simp-3d')?.dataset.simpleActiveLeg===id,pickId);
   assert.match(await p.locator('[data-simple-leg-selection]').innerText(),/^L3 · \+Z/);
   await shot('canvas-selection');
   await p.locator('#solver-drawing [data-rack-zoom="zoom-in"]').click();
   const zoomId=await tabs.first().getAttribute('data-simp-leg-tab');
   const zoomPick=await viewportCanvas.evaluate((c,id)=>{const xy=JSON.parse(c.dataset.simpleLegPickPoints)[id],r=c.getBoundingClientRect();return {x:r.left+xy[0]*r.width/c.width,y:r.top+xy[1]*r.height/c.height};},zoomId);
   if(viewport.width<500)await p.touchscreen.tap(zoomPick.x,zoomPick.y);else await p.mouse.click(zoomPick.x,zoomPick.y);
   await p.waitForFunction(id=>document.querySelector('#canvas-simp-3d')?.dataset.simpleActiveLeg===id,zoomId);
   assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
   await p.locator('#solver-drawing [data-canvas-reset]').click();


   await tabs.nth(1).click();await p.waitForFunction(()=>document.querySelector('[data-simp-leg-tab][aria-selected="true"]').getAttribute('aria-label').startsWith('Leg 2,'));
   await tabs.nth(1).press('ArrowRight');await p.waitForFunction(()=>document.querySelector('[data-simp-leg-tab][aria-selected="true"]').getAttribute('aria-label').startsWith('Leg 3,'));
   assert.equal(await p.locator('[data-simp-leg-tab][aria-selected="true"]').evaluate(e=>document.activeElement===e),true);
   await p.locator('[data-bundle-review-inputs="simp"]').click();
   await p.locator('[data-bundle-input-review-status="reviewed"]').waitFor();
   assert.equal(await review.evaluate(x=>x.open),false);
   await review.locator(':scope > summary').click();assert.equal(await review.evaluate(x=>x.open),true);await review.locator(':scope > summary').click();
   await tabs.nth(1).click();await p.waitForFunction(()=>document.querySelector('[data-simp-leg-tab][aria-selected="true"]').getAttribute('aria-label').startsWith('Leg 2,'));
   const length=panel.locator('[data-simp-seg-field="len"]'),canvas=p.locator('#canvas-simp-3d');
   await canvas.locator('xpath=..').waitFor();await p.locator('#canvas-simp-3d[data-bundle-canvas-ready="true"]').waitFor();
   const original=await length.inputValue(),image=await canvas.evaluate(c=>c.toDataURL());
   await length.scrollIntoViewIfNeeded();await length.fill(String(Number(original)+2));
   await p.locator('[data-bundle-input-review-status="unreviewed"]').waitFor();
   await p.locator('#canvas-simp-3d[data-bundle-canvas-ready="true"]').waitFor();
   assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),image,'geometry changes while the length field stays focused');
   assert.equal(await length.inputValue(),String(Number(original)+2));
   assert.equal(await length.evaluate(e=>document.activeElement===e),true);
   assert.equal(await review.evaluate(x=>x.open),false);
   const geometry=await p.evaluate(()=>{const c=document.querySelector('#solver-drawing'),t=document.querySelector('.simp-leg-editor'),f=document.activeElement,rect=e=>e.getBoundingClientRect().toJSON();return {canvas:rect(c),physicalCanvas:rect(document.querySelector('#canvas-simp-3d')),editor:rect(t),field:rect(f),drawingPosition:getComputedStyle(c).position,width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}});
   assert.ok(geometry.canvas.y<geometry.editor.y,'canvas before tabbed leg editor');
   assert.notEqual(geometry.drawingPosition,'sticky','drawing must not obscure the route editor');
   assert.ok(geometry.canvas.bottom<=geometry.editor.top+1,'drawing/editor must not overlap');
   const fieldHittable=await length.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===el||el.contains(hit);});
   assert.ok(fieldHittable,'active field must be physically hittable');
   if(viewport.width<920){
    const add=p.locator('#simp_btn_add_seg');await add.scrollIntoViewIfNeeded();
    const hittable=await add.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===el||el.contains(hit);});
    assert.ok(hittable,'mobile Add leg button must be physically hittable');
   }
   assert.ok(geometry.canvas.bottom>0&&geometry.canvas.top<geometry.height&&geometry.field.bottom>0&&geometry.field.top<geometry.height,'geometry and active field visible simultaneously');
   assert.ok(geometry.scrollWidth<=viewport.width+2,'no horizontal document scrolling');await shot('editing');
   await p.locator('#simp_btn_add_seg').click();
   await p.waitForFunction(()=>document.querySelectorAll('[data-simp-leg-tab]').length===4);
   assert.equal(await tabs.last().getAttribute('aria-selected'),'true');assert.equal(await panel.count(),1);
   await panel.locator('[data-simp-del]').click();await p.waitForFunction(()=>document.querySelectorAll('[data-simp-leg-tab]').length===3);
   assert.equal(await tabs.last().getAttribute('aria-selected'),'true');
   assert.equal(await panel.count(),1);
   assert.deepEqual(errors,[]);results.push({viewport,geometry,status:'PASS'});await shot('review');
  }catch(e){await shot('failure');throw e;}finally{await p.close();}
 }
 await writeFile(path.join(evidence,'leg-tabs-results.json'),JSON.stringify(results,null,2));
 console.log(JSON.stringify(results));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
