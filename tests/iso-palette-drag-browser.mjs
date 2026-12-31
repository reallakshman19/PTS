import assert from 'node:assert/strict';import {chromium} from 'playwright';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-palette-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));const l=s=>p.locator(s).first();
const save=async tag=>{const q=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await q).saveAs(out+'/'+tag+'.json');return JSON.parse(await readFile(out+'/'+tag+'.json','utf8'));};
const canvas=l('#iso3d-canvas-host'),drop=async(source,pt)=>{const r=await canvas.boundingBox();await l(source).dragTo(canvas,{targetPosition:{x:pt.x-r.x,y:pt.y-r.y}});};
const pipePt=async()=>l('#iso3d-svg .iso-base-pipes > [data-seg-id="S1"] line').evaluate(el=>{const a=el.getPointAtLength(el.getTotalLength()*.32).matrixTransform(el.getScreenCTM());return {x:a.x,y:a.y};});
const nodePt=async()=>p.waitForFunction(()=>{
 const el=document.querySelector('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="N1"]'),host=document.querySelector('#iso3d-canvas-host');
 if(!el?.isConnected||!el.getClientRects().length)return null;
 const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
 return hit&&host.contains(hit)?{x,y}:null;
}).then(h=>h.jsonValue());
try{
 await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');
 assert.equal(await l('[data-iso-comp="VALVE"]').getAttribute('draggable'),'false');assert.equal(await l('[data-iso-comp="VALVE"]').isDisabled(),true);
 await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('4000');await l('[data-iso-add-leg]').click();
 await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('219.1');await l('[data-iso-spec-wt]').fill('8.18');await l('[data-iso-apply-manual-spec]').click();await l('[data-iso-action="fit"]').click();
 const before=await save('before');assert.equal(before.doc.nodes.length,2);assert.equal(before.doc.segments.length,1);
 const external=await p.evaluateHandle(()=>{const d=new DataTransfer();d.setData('application/x-pipetools-iso-palette','forged');return d;});
 await canvas.dispatchEvent('drop',{dataTransfer:external});await external.dispose();
 assert.equal(await l('[data-iso-placement]').isVisible(),false);

 const r=await canvas.boundingBox();await drop('[data-iso-comp="VALVE"]',{x:r.x+35,y:r.y+35});assert.equal(await l('[data-iso-placement]').isVisible(),false);
 const rejected=await save('invalid-drop');assert.deepEqual(rejected.doc.nodes,before.doc.nodes);assert.deepEqual(rejected.doc.segments,before.doc.segments);
 await drop('[data-iso-comp="VALVE"]',await pipePt());await l('[data-iso-placement]').waitFor();await p.screenshot({path:out+'/valve-preview.png'});
 await l('[data-iso-placement-cancel]').click();const cancelled=await save('cancelled');assert.deepEqual(cancelled.doc.nodes,before.doc.nodes);assert.deepEqual(cancelled.doc.segments,before.doc.segments);
 await l('[data-iso-action="fit"]').click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await drop('[data-iso-mode="SUPPORT"]',await nodePt());await p.screenshot({path:out+'/support-drop.png'});
 await l('[data-iso-gesture-editor="addSupport"]').waitFor();assert.equal(await l('[data-iso-mode="SUPPORT"]').getAttribute('aria-pressed'),'true');assert.match(await l('.iso-support-existing').innerText(),/N1/);
 const supportReview=await save('support-review');assert.deepEqual(supportReview.doc.nodes,before.doc.nodes);assert.deepEqual(supportReview.doc.segments,before.doc.segments);
 await l('[data-iso-gesture-support-choice]').selectOption('ANCHOR');await p.screenshot({path:out+'/support-review.png'});await l('.iso-support-submit').click();
 const after=await save('anchor');assert.equal(after.doc.nodes.find(n=>n.id==='N1').restraint,'ANCHOR');assert.deepEqual(after.doc.segments,before.doc.segments);assert.equal(after.doc.nodes.find(n=>n.id==='N2').restraint,before.doc.nodes.find(n=>n.id==='N2').restraint);
 assert.deepEqual(errors,[]);await writeFile(out+'/receipt.json',JSON.stringify({externalDropRejected:true,invalidDropUnchanged:true,cancelledValveUnchanged:true,supportReviewUnchanged:true,anchorAppliedOnlyAfterConfirm:true,errors},null,2));console.log('NATIVE PALETTE PASS');
}catch(e){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await p.close();await browser.close();site.server.close();}
