import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-tie-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipt=[];
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));const l=s=>p.locator(s).first();
 const save=async tag=>{const wait=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();const d=await wait;await d.saveAs(out+'/'+width+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+width+'-'+tag+'.json','utf8'));};
 const point=async id=>l('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="'+id+'"]').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
 const count=()=>p.locator('#iso3d-svg .iso-base-pipes > [data-seg-id]').count();
 const drag=async (a,b,check)=>{
  if(width>=768){await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:8});await check();await p.mouse.up();}
  else{const s=await ctx.newCDPSession(p);await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});for(let i=1;i<=8;i++)await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(b.x-a.x)*i/8,y:a.y+(b.y-a.y)*i/8}]});await check();await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await s.detach();}
 };
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();
  const auto=l('[data-iso-toggle-autofit]');if(await auto.getAttribute('aria-pressed')==='true')await auto.click();
  for(const axis of ['+X','+Y','-X']){await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption(axis);await l('[data-iso-range-len]').fill('3000');await l('[data-iso-add-leg]').click();}
  assert.equal(await count(),3);
  await l('[data-iso-open="support"]').click();await l('[data-iso-sup-node]').selectOption('N1');await l('[data-iso-support-preset="ANCHOR"]').click();
  if(width<768)await l('#iso-inspector-panel [data-iso-close-drawer]').click();
  await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('-Y');await l('[data-iso-action="fit"]').click();
  const before=await save('before');assert.equal(before.doc.nodes.length,4);assert.equal(before.doc.segments.length,3);assert.equal(before.doc.nodes.find(n=>n.id==='N1').restraint,'ANCHOR');
  if(await l('[data-iso-overlay-btn="nts"]').getAttribute('aria-pressed')==='true'){assert.equal(await l('[data-iso-tie-existing]').isDisabled(),true);await l('[data-iso-overlay-btn="nts"]').click();}
  await l('[data-iso-tie-existing]').click();assert.equal(await l('[data-iso-tie-existing]').getAttribute('aria-pressed'),'true');await l('[data-iso-action="fit"]').click();await p.waitForTimeout(150);
  const a=await point('N4'),b=await point('N1');const miss={x:a.x+(b.x-a.x)*.5,y:a.y+(b.y-a.y)*.5};
  await drag(a,miss,async()=>{await p.waitForFunction(()=>document.querySelector('[data-iso-hud-drag]')?.textContent.includes('Point at an existing node'));});
  await p.locator('.iso-banner.is-err').filter({hasText:'Point at an existing node to tie.'}).waitFor();const blocked=await save('blocked');assert.deepEqual(blocked.doc.nodes,before.doc.nodes);assert.deepEqual(blocked.doc.segments,before.doc.segments);
  // Native workplane setting is an explicit engineering input; do not project endpoints silently.
  const plane=async elevation=>{
   const more=l('[data-iso-hud-more]');if(await more.getAttribute('aria-expanded')!=='true')await more.click();
   await l('[data-iso-plane="XY"]').click();
   await l('[data-iso-plane-elev]').fill(String(elevation));await l('[data-iso-plane-elev]').press('Tab');
   if(await more.getAttribute('aria-expanded')==='true')await more.click();
   await l('[data-iso-action="fit"]').click();await p.waitForTimeout(150);
  };
  await plane(1000);
  await drag(await point('N4'),await point('N1'),async()=>{await p.waitForFunction(()=>document.querySelector('[data-iso-hud-drag]')?.textContent.includes('outside the active working plane'));});
  await p.locator('.iso-banner.is-err').filter({hasText:'outside the active working plane'}).waitFor();const planeBlocked=await save('plane-blocked');assert.deepEqual(planeBlocked.doc.nodes,before.doc.nodes);assert.deepEqual(planeBlocked.doc.segments,before.doc.segments);
  await plane(0);
  await l('[data-iso-action="fit"]').click();await p.waitForTimeout(150);const a2=await point('N4'),b2=await point('N1');
  await drag(a2,b2,async()=>{await p.waitForFunction(()=>document.querySelector('[data-iso-hud-drag]')?.textContent.includes('TIE N4 → N1'));await p.screenshot({path:out+'/'+width+'-tie-preview.png'});});
  await p.waitForFunction(()=>document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]').length===4);
  const after=await save('after');assert.deepEqual(after.doc.nodes,before.doc.nodes);assert.deepEqual(after.doc.segments.slice(0,3),before.doc.segments);assert.equal(after.doc.segments[3].startNodeId,'N4');assert.equal(after.doc.segments[3].endNodeId,'N1');assert.equal(after.doc.nextNodeSeq,before.doc.nextNodeSeq);
  await p.screenshot({path:out+'/'+width+'-closed-loop.png'});await l('[data-iso-action="undo"]').click();const undone=await save('undo');assert.deepEqual(undone.doc.nodes,before.doc.nodes);assert.deepEqual(undone.doc.segments,before.doc.segments);
  await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-tie-existing]').click();assert.equal(await l('[data-iso-tie-existing]').getAttribute('aria-pressed'),'true');
  const chooser=p.waitForEvent('filechooser');await l('[data-iso-action="import-uxml"]').click();await(await chooser).setFiles(out+'/'+width+'-before.json');await p.waitForFunction(()=>document.body.innerText.includes('Opened '+innerWidth+'-before.json'));
  assert.equal(await p.locator('[data-iso-tie-existing][aria-pressed="true"]').count(),0);
  const reopened=await save('reopened');assert.deepEqual(reopened.doc.nodes,before.doc.nodes);assert.deepEqual(reopened.doc.segments,before.doc.segments);
  assert.deepEqual(errors,[]);receipt.push({width,height,beforeNodes:4,afterNodes:4,beforeSegments:3,afterSegments:4,blockedNoMutation:true,workingPlaneRejected:true,undoExact:true,reopenedExact:true,anchorRetained:true,errors});
 }catch(e){await p.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});console.error('TIE DEBUG',width,await p.evaluate(()=>({drag:document.querySelector('[data-iso-hud-drag]')?.outerHTML,banner:document.querySelector('.iso-banner')?.textContent,tool:document.querySelector('[data-iso-tie-existing]')?.outerHTML})));throw e;}finally{await ctx.close();}
}
try{await run(1440,900);await run(390,844);}finally{await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));await browser.close();site.server.close();}
console.log(JSON.stringify(receipt));
