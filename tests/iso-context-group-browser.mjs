import assert from 'node:assert/strict';import {chromium} from 'playwright';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-context-group-evidence');await mkdir(out,{recursive:true});const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipts=[];
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));const l=s=>p.locator(s).first();
 const menu=l('[data-iso-context-menu]');const save=async tag=>{const q=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await q).saveAs(out+'/'+width+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+width+'-'+tag+'.json','utf8'));};
 const open=async pt=>{if(width>=768)await p.mouse.click(pt.x,pt.y,{button:'right'});else{const s=await ctx.newCDPSession(p);await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await p.waitForTimeout(650);await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await s.detach();}await menu.waitFor();};
 const point=async(kind,id)=>p.waitForFunction(({kind,id})=>{
  const el=kind==='pipe'?document.querySelector('#iso3d-svg .iso-base-pipes > [data-seg-id="'+id+'"] line'):document.querySelector('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="'+id+'"]');
  const host=document.querySelector('#iso3d-canvas-host');if(!el?.getClientRects().length)return null;
  let x,y;if(kind==='pipe'){const a=el.getPointAtLength(el.getTotalLength()*.34).matrixTransform(el.getScreenCTM());x=a.x;y=a.y;}else{const r=el.getBoundingClientRect();x=r.x+r.width/2;y=r.y+r.height/2;}
  const h=document.elementFromPoint(x,y);return h&&host.contains(h)?{x,y}:null;
 },{kind,id}).then(h=>h.jsonValue());
 const fit=async()=>{await l('[data-iso-action="fit"]').click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const groups=()=>menu.locator('[role="group"]').evaluateAll(x=>x.map(e=>e.getAttribute('aria-label')));
 const contained=()=>menu.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;});
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('4000');await l('[data-iso-add-leg]').click();
  if(await l('[data-iso-overlay-btn="nts"]').getAttribute('aria-pressed')==='true')await l('[data-iso-overlay-btn="nts"]').click();
  const before=await save('before');await fit();await open(await point('pipe','S1'));
  assert.deepEqual(await groups(),['Properties & inputs','Route & geometry','Components','Remove']);assert.ok(await contained());
  const rows=menu.locator('[role="menuitem"]');assert.equal(await rows.count(),await menu.locator('svg[aria-hidden="true"]').count());await p.screenshot({path:out+'/'+width+'-grouped-pipe.png'});
  if(width>=768){await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement.dataset.isoContextAction),'remove');await p.keyboard.press('Home');assert.equal(await p.evaluate(()=>document.activeElement.dataset.isoContextAction),'spec');await p.keyboard.press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement.dataset.isoContextAction),'process');await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.activeElement.id),'iso3d-canvas-host');}
  else await l('[data-iso-context-close]').tap();await menu.waitFor({state:'hidden'});
  await fit();await open(await point('node','N2'));assert.ok((await groups()).includes('Restraints'));assert.ok(await l('[data-iso-context-action="tie:node"]').isVisible());await p.screenshot({path:out+'/'+width+'-node-context.png'});
  if(width>=768)await l('[data-iso-context-action="tie:node"]').click();else await l('[data-iso-context-action="tie:node"]').tap();
  await menu.waitFor({state:'hidden'});assert.equal(await l('[data-iso-tie-existing]').getAttribute('aria-pressed'),'true');const armed=await save('tie-armed');assert.deepEqual(armed.doc.nodes,before.doc.nodes);assert.deepEqual(armed.doc.segments,before.doc.segments);
  await l('[data-iso-tie-existing]').click();await fit();await open(await point('node','N1'));await l('[data-iso-context-action="addSupport"]').click();await l('[data-iso-gesture-editor="addSupport"]').waitFor();assert.match(await l('.iso-support-existing').innerText(),/N1/);await p.screenshot({path:out+'/'+width+'-support-context.png'});await l('[data-iso-gesture-close]').click();
  const cancelled=await save('cancelled');assert.deepEqual(cancelled.doc.nodes,before.doc.nodes);assert.deepEqual(cancelled.doc.segments,before.doc.segments);
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await fit();await open(await point('pipe','S1'));assert.deepEqual(await groups(),['Properties & inputs']);assert.equal(await menu.locator('[data-iso-context-action^="insert:"],[data-iso-context-action="remove"]').count(),0);await l('[data-iso-context-close]').click();assert.deepEqual(errors,[]);
  receipts.push({width,height,keyboardNavigation:width>=768,grouped:true,tieNativeNoMutation:true,supportCancelExact:true,viewOnly:true,errors});
 }catch(e){await p.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
try{await run(1440,900);await run(390,844);}finally{await writeFile(out+'/receipt.json',JSON.stringify(receipts,null,2));await browser.close();site.server.close();}
console.log(JSON.stringify(receipts));
