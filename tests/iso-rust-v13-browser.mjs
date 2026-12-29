/** Actual packaged 3D ISO Draw entrypoint, real browser worker, no remote solver/backend. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import {createEmptyIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
const root=path.resolve(process.env.PIPESPEC_SITE_ROOT??'_site'),out=path.resolve(process.env.PIPESPEC_TEST_DIR??'rust-v13-browser-evidence');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://localhost'),relative=decodeURIComponent(url.pathname).replace(/^\/candidate\//,'');
   const file=path.resolve(root,relative);if(!file.startsWith(root+path.sep))throw Error('outside static root');
   const data=await readFile(file);res.writeHead(200,{'content-type':mime[path.extname(file)]??'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.RUST_CHROMIUM_EXECUTABLE?{executablePath:process.env.RUST_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu']}:{})});
const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
const page=await ctx.newPage();page.setDefaultTimeout(60000);const errors=[],external=[],receipts=[];
page.on('pageerror',e=>errors.push(e.message));
let delayWasm=false,wasmRequests=[];
await page.route('**/*',async route=>{
 const url=route.request().url();
 if(!url.startsWith(origin)&&!url.startsWith('data:')&&!url.startsWith('blob:')){external.push(url);return route.abort();}
 if(url.endsWith('fea_kernel_rs_bg.wasm')){wasmRequests.push(url);if(delayWasm)await new Promise(r=>setTimeout(r,500));}
 try{await route.continue();}catch{}
});
const click=async s=>{const l=page.locator(s).first();await l.scrollIntoViewIfNeeded();await l.click();};
const project=(invalid=false)=>{
 const doc={...createEmptyIsoDoc(),nodes:[{id:'N1',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N2',x:1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:invalid?null:114.3,thickness:6,material:invalid?'EXPLICIT_TEST_MATERIAL_UNKNOWN':'A106 Gr B',meta:{modulusMPa:200000,explicitModulusOverride:true,...(!invalid?{poisson:.3}:{}),densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}],nextNodeSeq:3,nextSegSeq:2,activeNodeId:'N2'};
 return {schema:'pipetools-iso3d-project/v1',doc,solverMode:'AUTO',solverConfig:{accelerationMmS2:[0,0,-9806.65],tInstall:70}};
};
async function importProject(invalid){
 page.once('dialog',d=>d.accept());
 await page.locator('input[data-iso-uxml-file]').setInputFiles({name:'synthetic-rust-v13.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project(invalid)))});
 await page.locator('.iso-banner').filter({hasText:'Opened synthetic-rust-v13.json'}).first().waitFor();
 if(!await page.locator('[data-rust-engine]').isVisible())await click('[data-iso-open="solver"]');
}
async function review(){
 await page.locator('text=Loading material library for this model…').waitFor({state:'hidden'});
 await click('[data-rust-review]');
 await page.locator('[data-rust-reviewed-summary]').waitFor();
 await page.locator('[data-rust-confirm]').check();
}
try{
 await page.goto(origin+'/candidate/pipetools/index.html?fresh=1',{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,undefined,{timeout:120000});
 await click('[data-module="3D Iso Draw"]');await page.locator('#iso3d-svg').waitFor();
 await importProject(false);
 assert.equal(await page.locator('[data-rust-engine]').inputValue(),'EXISTING');assert.equal(wasmRequests.length,0);
 await page.locator('[data-rust-engine]').selectOption('COMPARE');
 assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
 await review();
 delayWasm=true;await click('[data-iso-run-solve]');
 await click('[data-iso-cancel-solve]');delayWasm=false;
 await page.waitForTimeout(600);assert.equal(await page.locator('[data-rust-receipt]').count(),0);
 await click('[data-iso-run-solve]');
 await page.locator('[data-rust-receipt]').waitFor({timeout:120000});
 assert.match(await page.locator('[data-rust-receipt]').innerText(),/code NOT EVALUATED/);
 assert.match(await page.locator('[data-rust-receipt]').innerText(),/NUMERICAL_COMPARISON/);
 const download=page.waitForEvent('download');await click('[data-rust-download]');const file=path.join(out,'iso-rust-v13-receipt.json');await (await download).saveAs(file);
 const r=JSON.parse(await readFile(file,'utf8'));assert.equal(r.result.passesB313,null);assert.equal(r.engineeringQualified,false);
 assert.deepEqual(r.spec.reviewedSource.nodeIds,['N1','N2']);assert.ok(Math.abs(r.result.caseResults[0].nodeDofs[1][1]*1000+.03271692404263872)<1e-9);
 const signedDownload=page.waitForEvent('download');await click('[data-rust-signed]');await (await signedDownload).saveAs(path.join(out,'iso-rust-v13-signed.json'));
 await page.screenshot({path:path.join(out,'iso-rust-v13-accepted.png')});
 const resultRows=page.locator('[data-iso-case-detail="case-disp"]');
 await resultRows.waitFor();assert.match(await resultRows.innerText(),/Displacements/);
 assert.ok(wasmRequests.length>0&&wasmRequests.every(url=>url.startsWith(origin+'/candidate/')));
 receipts.push({check:'actual packaged cold Compare Both, cancellation/restart, signed native tables',receipt:r.receiptSha256,passed:true});
 const saveEditable=async name=>{
  const pending=page.waitForEvent('download');await click('[data-iso-action="export-uxml"]');
  const target=path.join(out,name);await (await pending).saveAs(target);
  return {target,doc:fromIsoUxmlXml(await readFile(target,'utf8'))};
 };
 const initial=await saveEditable('iso-rust-live-before.uxml');
 const length=d=>{const e=d.segments[0],a=d.nodes.find(n=>n.id===e.startNodeId),b=d.nodes.find(n=>n.id===e.endNodeId);return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);};
 assert.ok(Math.abs(length(initial.doc)-1000)<1e-8);assert.equal(initial.doc.nodes[0].restraint,'ANCHOR');
 await click('[data-iso-strip] [data-iso-toggle-edit-mode]');
 if(await page.locator('[data-iso-close-drawer]').isVisible())await click('[data-iso-close-drawer]');
 await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
 const hit=await page.waitForFunction(()=>{
  const line=document.querySelector('#iso3d-svg [data-seg-id="S1"] line');if(!line)return null;
  for(const f of [.5,.4,.6,.3,.7]){
   const p=line.getPointAtLength(line.getTotalLength()*f).matrixTransform(line.getScreenCTM());
   if(document.elementFromPoint(p.x,p.y)?.closest('[data-iso-hit]')?.dataset.isoHitId==='S1')return [p.x,p.y];
  }return null;
 }).then(h=>h.jsonValue());
 await page.mouse.click(...hit);
 await page.locator('[data-seg-id="S1"].is-selected').waitFor({state:'attached'});
 await click('[data-iso-bubble="length"]');
 const len=page.locator('[data-iso-gesture-editor="length"] [data-iso-gesture-field="length"]');
 if(!await len.isVisible())await click('[data-iso-canvas-command="length"]');
 await page.locator('[data-iso-gesture-editor="length"] [data-iso-gesture-field="fixedEnd"]').selectOption('start');
 await len.fill('1200');await click('[data-iso-gesture-apply]');
 await page.locator('.iso-banner').filter({hasText:'Resized S1'}).first().waitFor();
 const edited=await saveEditable('iso-rust-live-edited.uxml');
 assert.ok(Math.abs(length(edited.doc)-1200)<1e-8);assert.equal(edited.doc.nodes.find(n=>n.restraint==='ANCHOR').x,0);
 await click('[data-iso-action="undo"]');
 await page.locator('.iso-banner').filter({hasText:'Undone last edit'}).first().waitFor();
 const undone=await saveEditable('iso-rust-live-undone.uxml');assert.ok(Math.abs(length(undone.doc)-1000)<1e-8);
 page.once('dialog',d=>d.accept());await page.locator('input[data-iso-uxml-file]').setInputFiles(edited.target);
 await page.locator('.iso-banner').filter({hasText:'Imported UXML'}).first().waitFor();
 const reopened=await saveEditable('iso-rust-live-reopened.uxml');assert.ok(Math.abs(length(reopened.doc)-1200)<1e-8);
 assert.equal(reopened.doc.nodes.find(n=>n.restraint==='ANCHOR').x,0);
 receipts.push({check:'actual user length edit, undo and normal editable UXML reopen',passed:true});

 await importProject(true);await page.locator('[data-rust-engine]').selectOption('RUST');await page.locator('text=Loading material library for this model…').waitFor({state:'hidden'});await click('[data-rust-review]');
 const alert=page.locator('[data-rust-panel] [role="alert"]');await alert.waitFor();assert.match(await alert.innerText(),/Missing OD|OD\/Wall|section/i);
 assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
 await page.locator('[data-rust-engine]').selectOption('EXISTING');assert.equal(await page.locator('[data-rust-engine]').inputValue(),'EXISTING');
 receipts.push({check:'missing OD/wall HOLD and default explicit legacy route remains selectable',passed:true});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'iso-rust-v13-browser.json'),JSON.stringify({receipts,wasmRequests,errors,external},null,2)+'\n');
 console.log('Rust V1.3 actual packaged UI PASS:',receipts);
}finally{await ctx.close();await browser.close();server.close();}
