import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-professional-ux-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipts=[];
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true});const p=await ctx.newPage(),errors=[],bad=[],solver=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&r.url().startsWith('http://127.0.0.1:'))bad.push([r.status(),r.url()]);});p.on('request',r=>{if(/\/(?:isoSolve(?:Job|Worker)|isoSolverPanel|isoRust(?:Run|Engine)|rust-pipe-stress)\//.test(r.url()))solver.push(r.url());});
 const l=s=>p.locator(s).first(),press=s=>width<768?l(s).tap():l(s).click(),geo=()=>p.evaluate(()=>{const out={};for(const k of ['#iso3d-canvas-host','.iso-side-col','#iso-left-explorer']){const el=document.querySelector(k),r=el.getBoundingClientRect();out[k]={x:r.x,y:r.y,w:r.width,h:r.height};}out.overflow=document.documentElement.scrollWidth>innerWidth;return out;});
 const save=async tag=>{const dl=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await dl).saveAs(out+'/'+width+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+width+'-'+tag+'.json','utf8'));};
 const hit=async()=>l('#iso3d-svg .iso-base-pipes > [data-seg-id="S1"] line').evaluate(el=>{const x=el.getPointAtLength(el.getTotalLength()*.4).matrixTransform(el.getScreenCTM());return {x:x.x,y:x.y};});
 const checkMenuBounds=()=>p.evaluate(()=>{const r=document.querySelector('[data-iso-context-menu]').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;});
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');await l('#iso3d-svg').waitFor();
  assert.equal(await l('#iso-left-explorer').isVisible(),width>=1280);
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('4000');await l('[data-iso-add-leg]').click();
  await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('219.1');await l('[data-iso-spec-wt]').fill('8.18');await l('[data-iso-apply-manual-spec]').click();
  const groups=await p.locator('[data-iso-spec-drawer] .iso-waterfall-section').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')));
  assert.deepEqual(groups,['Section dimensions','Line identity','PipeSpec catalogue','Material and sources']);
  const dimensions=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-iso-spec-od],[data-iso-spec-wt],[data-iso-spec-sch]')).map(el=>({width:el.getBoundingClientRect().width,value:el.value})));
  assert.equal(dimensions.length,3);assert.ok(dimensions.every(x=>x.width>=100),JSON.stringify(dimensions));
  await l('[data-iso-line-rating]').fill('not-a-class');await p.getByRole('button',{name:'Set line properties',exact:true}).click();await p.getByText('Enter a Class such as 150 or 600, or clear the rating.').waitFor();
  await l('[data-iso-line-rating]').fill('150');await l('[data-iso-line-no]').fill('UX-DEMO-08');await p.getByRole('button',{name:'Set line properties',exact:true}).click();
  await l('[data-iso-action="fit"]').click();const before=await save('before');
  assert.equal(before.doc.segments[0].meta.lineNo,'UX-DEMO-08');assert.equal(before.doc.segments[0].meta.rating,'150');assert.equal(before.doc.segments[0].diameter,219.1);assert.equal(before.doc.segments[0].thickness,8.18);
  receipts.push({width,groups,dimensions,invalidRatingRejected:true,lineIdentityPersisted:true});
  const ribbon=await p.evaluate(()=>{const s=document.querySelector('[data-iso-strip]'),b=s.getBoundingClientRect();const items=[...s.querySelectorAll('button,summary')].filter(x=>x.getClientRects().length).map(x=>{const r=x.getBoundingClientRect();return {text:x.innerText,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right};});return {height:b.height,right:b.right,items};});
  assert.ok(ribbon.items.every(x=>x.right<=ribbon.right+1),JSON.stringify(ribbon));
  if(width>=1366)assert.ok(Math.max(...ribbon.items.map(x=>x.y))-Math.min(...ribbon.items.map(x=>x.y))<8,JSON.stringify(ribbon));
  await press('[data-iso-file-menu] summary');const menu=l('.iso-file-menu-popup');await menu.waitFor();
  const popBounds=await menu.boundingBox();assert.ok(popBounds.x>=0&&popBounds.x+popBounds.width<=width+1&&popBounds.y+popBounds.height<=height+1,JSON.stringify(popBounds));
  for(const key of ['sample','wt01','export-project-uxml','export-pdf'])assert.equal(await l('[data-iso-action="'+key+'"]').isVisible(),true);
  await p.screenshot({path:out+'/'+width+'-file-menu.png'});
  const nativePending=p.waitForEvent('download');await press('[data-iso-action="export-project-uxml"]');const native=await nativePending;await native.saveAs(out+'/'+width+'-native.uxml');assert.ok((await readFile(out+'/'+width+'-native.uxml','utf8')).includes('219.1'));
  await menu.waitFor({state:'hidden'});await press('[data-iso-file-menu] summary');await press('[data-iso-action="export-pdf"]');await l('.iso-pdf-settings').waitFor();await l('[data-iso-pdf-cancel]').click();await l('.iso-pdf-settings').waitFor({state:'hidden'});
  receipts.push({width,ribbonHeight:ribbon.height,fileMenu:popBounds,allVisibleControlsContained:true,nativeExport:true,pdfDialogCancel:true});

  if(!await l('#iso-left-explorer').isVisible())await l('[data-iso-explorer-toggle]').click();
  await l('#iso-left-explorer').waitFor();assert.match(await l('[data-iso-explorer-count]').innerText(),/2N · 1S/);
  await l('[data-iso-explorer-filter="spans"]').click();await l('[data-iso-explorer-search]').fill('s1');assert.equal(await p.locator('[data-iso-explorer-kind="segment"][data-iso-explorer-id="S1"]').count(),1);
  await l('[data-iso-explorer-kind="segment"][data-iso-explorer-id="S1"]').click();await p.waitForFunction(()=>document.querySelector('[data-iso-line-properties="S1"]'));
  if(width>=1280){assert.equal(await l('#iso-left-explorer').isVisible(),true);await l('[data-iso-explorer-search]').fill('');await l('[data-iso-explorer-filter="all"]').click();}
  else assert.equal(await l('#iso-left-explorer').isVisible(),false);
  const open=await geo();await p.screenshot({path:out+'/'+width+'-professional.png'});
  if(width>=1280){await l('[data-iso-explorer-toggle]').click();await l('#iso-left-explorer').waitFor({state:'hidden'});const collapsed=await geo();assert.ok(collapsed['#iso3d-canvas-host'].w>open['#iso3d-canvas-host'].w+170);await l('[data-iso-side-toggle]').click();const both=await geo();assert.ok(both['#iso3d-canvas-host'].w>collapsed['#iso3d-canvas-host'].w);await l('[data-iso-side-toggle]').click();await l('[data-iso-explorer-toggle]').click();receipts.push({width,open,collapsed,both});}
  await l('[data-iso-action="fit"]').click();await p.waitForTimeout(200);const pt=await hit();
  if(width>=768){await p.mouse.click(pt.x,pt.y,{button:'right'});await l('[data-iso-context-menu]').waitFor();assert.match(await l('[data-iso-context-menu]').innerText(),/S1 · PIPE/);assert.ok(await l('[data-iso-context-action="insert:VALVE"]').isVisible());assert.ok(await checkMenuBounds());await p.screenshot({path:out+'/'+width+'-context.png'});await l('[data-iso-context-action="spec"]').click();await l('[data-iso-context-menu]').waitFor({state:'hidden'});
   const beforeDrag=await p.evaluate(()=>document.querySelector('#iso3d-svg').innerHTML);const pt2=await hit();await p.mouse.move(pt2.x,pt2.y);await p.mouse.down({button:'right'});await p.mouse.move(pt2.x+45,pt2.y+10,{steps:5});await p.mouse.up({button:'right'});await p.waitForTimeout(200);assert.equal(await l('[data-iso-context-menu]').isVisible(),false);assert.notEqual(await p.evaluate(()=>document.querySelector('#iso3d-svg').innerHTML),beforeDrag);
   await l('[data-iso-action="fit"]').click();await p.waitForTimeout(200);const pt3=await hit();await p.mouse.click(pt3.x,pt3.y,{button:'right'});await l('[data-iso-context-action="insert:VALVE"]').click();await l('[data-iso-placement]').waitFor();await l('[data-iso-placement-cancel]').click();
  }else{const touch=await ctx.newCDPSession(p);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await p.waitForTimeout(650);await l('[data-iso-context-menu]').waitFor();await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();assert.ok(await checkMenuBounds());await l('[data-iso-context-action="spec"]').click();await l('[data-iso-context-menu]').waitFor({state:'hidden'});await l('[data-iso-explorer-toggle]').click();await l('[data-iso-explorer-close]').click();assert.equal(await l('#iso-left-explorer').isVisible(),false);}
  const after=await save('after');assert.deepEqual(after.doc.nodes,before.doc.nodes);assert.deepEqual(after.doc.segments,before.doc.segments);
  assert.equal(await p.locator('[data-iso-run-solve],[data-iso-open="solver"],[data-iso-export-results]').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);assert.deepEqual(solver,[]);assert.equal((await geo()).overflow,false);receipts.push({width,height,modelExact:true,solverDispatch:solver.length,errors,bad});
 }finally{await ctx.close();}
}
try{for(const [w,h] of [[1440,900],[1366,768],[1024,768],[390,844]])await run(w,h);}finally{await writeFile(out+'/receipts.json',JSON.stringify(receipts,null,2));await browser.close();site.server.close();}
console.log(JSON.stringify(receipts));
