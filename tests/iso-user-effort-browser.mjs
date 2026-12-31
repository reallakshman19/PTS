/** Paired, actual native UI journey; count intentional actions, not automation waits. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
import {matchIsoProjection} from './iso-paired-viewport-ready.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-effort-evidence');await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}),results={};
async function run(side,root){
 const r=results[side]={actions:[],errors:[]},server=await startStaticServer(resolve(root)),p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});p.on('pageerror',e=>r.errors.push(e.message));
 const l=s=>p.locator(s).first();
 const count=(kind,detail)=>r.actions.push({kind,detail});
 const click=async s=>{await l(s).click();count('click',s);};
 const select=async(s,v)=>{await l(s).selectOption(v);count('dropdown',s+'='+v);};
 const fill=async(s,v)=>{await l(s).fill(v);count('field',s+'='+v);};
 const hit=async pt=>{await p.mouse.click(pt.x,pt.y);count('click','canvas');};
 const drag=async(s,pt)=>{const canvas=l('#iso3d-canvas-host'),box=await canvas.boundingBox();await l(s).dragTo(canvas,{targetPosition:{x:pt.x-box.x,y:pt.y-box.y}});count('drag',s);};
 const pipePoint=()=>l('#iso3d-svg .iso-base-pipes > [data-seg-id="S1"] line').evaluate(e=>{const a=e.getPointAtLength(e.getTotalLength()*.32).matrixTransform(e.getScreenCTM());return{x:a.x,y:a.y};});
 const nodePoint=()=>p.waitForFunction(()=>{const e=document.querySelector('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="N1"]');if(!e?.isConnected||!e.getClientRects().length)return null;const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return document.elementFromPoint(x,y)?.closest('[data-iso-hit]')?.dataset.isoHitId==='N1'?{x,y}:null;}).then(h=>h.jsonValue());
 const save=async tag=>{const d=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await d).saveAs(out+'/'+side+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+side+'-'+tag+'.json','utf8'));}; // evidence-only save excluded except final
 try{
  await p.goto('http://127.0.0.1:'+server.port+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
  await selectBrowserModule(p,'3D Iso Draw');await l('#iso3d-svg').waitFor();await matchIsoProjection(p,{width:1074,height:594});
  await click('[data-iso-strip] [data-iso-toggle-edit-mode]');await click('[data-iso-mode="DRAW"]');await select('[data-iso-route-direction]','+X');await fill('[data-iso-range-len]','4000');await click('[data-iso-add-leg]');
  await click('[data-iso-open="spec"]');await fill('[data-iso-spec-od]','219.1');await fill('[data-iso-spec-wt]','8.18');await click('[data-iso-apply-manual-spec]');await click('[data-iso-action="fit"]');
  const before=await save('before');assert.equal(before.doc.nodes.length,2);assert.equal(before.doc.segments.length,1);r.setupActions=r.actions.length;
  if(side==='candidate')await drag('[data-iso-comp="VALVE"]',await pipePoint());else{await click('[data-iso-comp="VALVE"]');await hit(await pipePoint());}
  await l('[data-iso-placement]').waitFor();await click('[data-iso-placement-cancel]');const cancel=await save('cancel');assert.deepEqual(cancel.doc.nodes,before.doc.nodes);assert.deepEqual(cancel.doc.segments,before.doc.segments);
  r.valveActions=r.actions.length-r.setupActions;await p.screenshot({path:out+'/'+side+'-after-valve.png'});
  await click('[data-iso-action="fit"]');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  if(side==='candidate')await drag('[data-iso-mode="SUPPORT"]',await nodePoint());else{await click('[data-iso-mode="SUPPORT"]');await hit(await nodePoint());}
  await l('[data-iso-gesture-editor="addSupport"]').waitFor();await select('[data-iso-gesture-support-choice]','ANCHOR');await click('.iso-support-submit');
  const final=await save('final');count('click','Save project');assert.deepEqual(final.doc.segments,before.doc.segments);assert.notDeepEqual(final.doc.nodes,before.doc.nodes);
  await p.screenshot({path:out+'/'+side+'-support.png'});r.final={nodes:final.doc.nodes,segments:final.doc.segments};r.total=r.actions.length;r.status='DONE';assert.deepEqual(r.errors,[]);
 }catch(e){r.status='FAILED';r.error=String(e).slice(0,1500);await p.screenshot({path:out+'/'+side+'-failure.png'}).catch(()=>{});}finally{await p.close();server.server.close();}
}
try{await run('baseline',process.env.ISO_SCALE_BASELINE_ROOT);await run('candidate',process.env.PIPESPEC_SITE_ROOT);
if(Object.values(results).every(x=>x.status==='DONE')){assert.deepEqual(results.baseline.final,results.candidate.final);}
}finally{await writeFile(out+'/receipt.json',JSON.stringify(results,null,2));await browser.close();}
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([k,v])=>[k,{status:v.status,total:v.total,setup:v.setupActions,valve:v.valveActions,error:v.error}]))));

if(Object.values(results).length!==2||Object.values(results).some(x=>x.status!=='DONE'))process.exitCode=1;
