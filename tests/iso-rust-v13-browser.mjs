/** Actual packaged 3D ISO Draw entrypoint, real browser worker, no remote solver/backend. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import {createEmptyIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {eventBenchmark,eventOracle} from './fixtures/iso3d-event-analytical.mjs';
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
page.on('dialog',d=>d.accept());
let delayWasm=false,wasmRequests=[];
await page.route('**/*',async route=>{
 const url=route.request().url();
 if(!url.startsWith(origin)&&!url.startsWith('data:')&&!url.startsWith('blob:')){external.push(url);return route.abort();}
 if(url.endsWith('fea_kernel_rs_bg.wasm')){wasmRequests.push(url);if(delayWasm)await new Promise(r=>setTimeout(r,500));}
 try{await route.continue();}catch{}
});
// A material-pack refresh can replace inspector buttons. Let locator.click own
// scrolling and actionability in one retryable operation, not a separate stale handle.
const click=async s=>{await page.locator(s).first().click();};
const project=(invalid=false)=>{
 const doc={...createEmptyIsoDoc(),nodes:[{id:'N1',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N2',x:1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:invalid?null:114.3,thickness:6,material:invalid?'EXPLICIT_TEST_MATERIAL_UNKNOWN':'A106 Gr B',meta:{modulusMPa:200000,explicitModulusOverride:true,...(!invalid?{poisson:.3}:{}),densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}],nextNodeSeq:3,nextSegSeq:2,activeNodeId:'N2'};
 return {schema:'pipetools-iso3d-project/v1',doc,solverMode:'AUTO',solverConfig:{accelerationMmS2:[0,0,-9806.65],tInstall:70}};
};
async function importProject(invalid){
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
 if(process.env.ISO_FULL_EDITION!=='1'){
  await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,undefined,{timeout:120000});
  await click('[data-module="3D Iso Draw"]');
 }else assert.match(await page.title(),/Simplified Analysis/);
 await page.locator('#iso3d-svg').waitFor();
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
 // Actual original-result import; source values from independent dry cantilever statics.
 await click('[data-rust-signed-benchmark] summary');
 const pendingTemplate=page.waitForEvent('download');await click('[data-rust-original-template]');const templateFile=path.join(out,'signed-original-template.json');await (await pendingTemplate).saveAs(templateFile);
 const template=JSON.parse(await readFile(templateFile,'utf8'));assert.ok(template.rows.every(r=>r.values.every(v=>v===null)));
 const q=Math.PI/4*(.1143**2-(.1143-2*.006)**2)*7850*9.80665;
 const target=template.rows.find(r=>r.targetKey===JSON.stringify(['node','N1',null,'reactionForce']));
 Object.assign(target,{sourceRecord:'hand gravity reaction N1',values:[0,q,0],sense:1});
 Object.assign(template,{sourceRef:'Authored independent hand reference',referenceFrame:'Y-up right handed',frameReviewed:true,rows:[target]});
 await page.locator('[data-rust-original-reference]').setInputFiles({name:'authored-original.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(template))});
 await page.locator('[data-rust-original-report]').waitFor();assert.match(await page.locator('[data-rust-original-report]').innerText(),/1\/\d+ rows compared.*0 sign reversals/);
 const pendingCompare=page.waitForEvent('download');await click('[data-rust-original-comparison]');const compareFile=path.join(out,'signed-comparison.json');await (await pendingCompare).saveAs(compareFile);
 const signedComparison=JSON.parse(await readFile(compareFile,'utf8'));assert.ok(Math.abs(signedComparison.rows[0].delta[1])<1e-7);
 receipts.push({check:'actual signed benchmark template import and signed delta export',passed:true});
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
 await click('[data-engineering-table]');
 const engineer=page.getByRole('dialog',{name:'Engineering Table'});
 await engineer.waitFor();
 if(await engineer.getByRole('button',{name:'Enter Edit',exact:true}).isVisible())await engineer.getByRole('button',{name:'Enter Edit',exact:true}).click();
 await engineer.getByRole('button',{name:/^Nodes · /}).click();
 await engineer.getByRole('cell',{name:'N2',exact:true}).click();
 await engineer.getByRole('textbox',{name:'x',exact:true}).fill('1200');
 await engineer.getByRole('button',{name:'Stage row',exact:true}).click();
 await engineer.getByRole('button',{name:'Apply changes',exact:true}).click();
 await page.locator('.iso-banner').filter({hasText:'Engineering inputs updated.'}).first().waitFor();
 const edited=await saveEditable('iso-rust-live-edited.uxml');
 assert.ok(Math.abs(length(edited.doc)-1200)<1e-8);assert.equal(edited.doc.nodes.find(n=>n.restraint==='ANCHOR').x,0);
 await click('[data-iso-action="undo"]');
 await page.locator('.iso-banner').filter({hasText:'Undone last edit'}).first().waitFor();
 const undone=await saveEditable('iso-rust-live-undone.uxml');assert.ok(Math.abs(length(undone.doc)-1000)<1e-8);
 await page.locator('input[data-iso-uxml-file]').setInputFiles(edited.target);
 await page.locator('.iso-banner').filter({hasText:'Imported UXML'}).first().waitFor();
 const reopened=await saveEditable('iso-rust-live-reopened.uxml');assert.ok(Math.abs(length(reopened.doc)-1200)<1e-8);
 assert.equal(reopened.doc.nodes.find(n=>n.restraint==='ANCHOR').x,0);
 receipts.push({check:'actual user length edit, undo and normal editable UXML reopen',passed:true});


 // Separate real JS precision-frame cyclic worker; no Rust/native-default replacement.
 const cyclicProject=project(false);cyclicProject.doc.nodes[1].x=2000;
 await page.locator('input[data-iso-uxml-file]').setInputFiles({name:'authored-cyclic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cyclicProject))});
 await page.locator('.iso-banner').filter({hasText:'Opened authored-cyclic.json'}).first().waitFor();
 if(!await page.locator('[data-iso-cyclic-panel]').isVisible())await click('[data-iso-open="solver"]');
 await page.locator('text=Loading material library for this model…').waitFor({state:'hidden'});
 await click('[data-iso-cyclic-panel] summary');
 const cyclicLaw=page.locator('[data-iso-cyclic-law-row="0"]');
 await cyclicLaw.locator('[data-iso-cyclic-law-field="id"]').fill('AUTHORED-CYCLIC');
 await cyclicLaw.locator('[data-iso-cyclic-law-field="nodeId"]').selectOption('N2');
 await cyclicLaw.locator('[data-iso-cyclic-law-field="axis"]').selectOption('Z');
 await cyclicLaw.locator('[data-iso-cyclic-law-field="direction"]').selectOption('DOUBLE_ACTING');
 for(const [field,value] of [['k1','1000'],['k2','100'],['fy','30']])await cyclicLaw.locator('[data-iso-cyclic-law-field="'+field+'"]').fill(value);
 await page.locator('[data-iso-cyclic-factors]').fill('0,.1,1,2,1.95,1,0,-1,-2,-1.95,0,1');
 await page.locator('[data-iso-cyclic-acceleration]').fill('0,0,-9806.65');
 await page.locator('[data-iso-cyclic-iterations]').fill('32');
 await click('[data-iso-cyclic-run]');
 await page.locator('[data-iso-cyclic-result],[data-iso-cyclic-error]').first().waitFor({timeout:120000});
 assert.equal(await page.locator('[data-iso-cyclic-error]').count(),0,await page.locator('[data-iso-cyclic-panel]').innerText());
 const cycText=await page.locator('[data-iso-cyclic-result]').innerText();
 for(const branch of ['REFERENCE_CALCULATED','YIELD_NEGATIVE','ELASTIC','YIELD_POSITIVE'])assert.match(cycText,new RegExp(branch));
 const cyclicDl=page.waitForEvent('download');await click('[data-iso-cyclic-download]');const cyclicFile=path.join(out,'cyclic-frame-receipt.json');await (await cyclicDl).saveAs(cyclicFile);
 const cyclicReceipt=JSON.parse(await readFile(cyclicFile,'utf8'));assert.equal(cyclicReceipt.receipt.acceptedSteps,12);assert.equal(cyclicReceipt.receipt.engineeringQualified,false);
 receipts.push({check:'actual existing precision-frame cyclic worker; unloading, reversal, 12 accepted increments',passed:true});
 // Explicit event alignment on the authored inclined, positive-gap friction model.
 const {E,G,D,t,rho,fluid,ins,insrho,L,N}=eventBenchmark;
 const angle=30,mu=.2,gapM=.0001,C=Math.cos(angle*Math.PI/180),S=Math.sin(angle*Math.PI/180);
 const contact={...createEmptyIsoDoc(),nodes:[],segments:[],nextNodeSeq:N+2,nextSegSeq:N+1};
 for(let i=0;i<=N;i++){
  contact.nodes.push({id:'N'+i,x:L*1000*C*i/N,y:0,z:L*1000*S*i/N,restraint:i===0?'ANCHOR':'FREE'});
  if(i<N)contact.segments.push({id:'P'+i,type:'PIPE',startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:D*1000,thickness:t*1000,material:'A106 Gr B',meta:{modulusMPa:E/1e6,explicitModulusOverride:true,poisson:E/(2*G)-1,densityKgM3:rho,fluidDensityKgM3:fluid,insulationMm:ins*1000,insulationDensityKgM3:insrho}});
 }
 const rest=applyNodeSupport(contact,'N'+N,{preset:'REST',tangentAxis:'X',sourceSupportId:'AUTHORED-TIP',frictionCoefficient:mu,clearances:[{role:'rest',axis:'Z',neg:gapM*1000,pos:'free'}]});assert.ok(rest.ok,rest.error);
 await page.locator('input[data-iso-uxml-file]').setInputFiles({name:'authored-event.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...project(false),doc:rest.doc}))});
 await page.locator('.iso-banner').filter({hasText:'Opened authored-event.json'}).first().waitFor();
 if(!await page.locator('[data-rust-engine]').isVisible())await click('[data-iso-open="solver"]');
 await page.locator('[data-rust-engine]').selectOption('RUST');
 await page.locator('[data-rust-scheduleMode]').selectOption('EVENT_ALIGNED');
 await page.locator('[data-rust-fractionTolerance]').fill('0.0000001');await page.locator('[data-rust-maxProbeCalls]').fill('128');
 // Inputs use change events; blur explicitly before review.
 await page.locator('[data-rust-maxProbeCalls]').press('Tab');
 await review();await click('[data-iso-run-solve]');
 await page.locator('[data-rust-event-receipt]').waitFor({timeout:120000});assert.match(await page.locator('[data-rust-event-receipt]').innerText(),/APPLIED/);
 const eventDl=page.waitForEvent('download');await click('[data-rust-event-download]');const eventFile=path.join(out,'event-schedule.json');await (await eventDl).saveAs(eventFile);
 const nativeDl=page.waitForEvent('download');await click('[data-rust-download]');const nativeFile=path.join(out,'event-native-receipt.json');await (await nativeDl).saveAs(nativeFile);
 const schedule=JSON.parse(await readFile(eventFile,'utf8')),native=JSON.parse(await readFile(nativeFile,'utf8'));
 assert.equal(schedule.acceptedNativeReceiptSha256,native.receiptSha256);
 assert.deepEqual(schedule.acceptedFractions,native.result.caseHistory.filter(h=>h.accepted).map(h=>h.fraction));
 const tip=native.result.caseResults[0].supportReactions.find(x=>x.nodeIndex===N),oracle=eventOracle({angle,mu,gapM});
 assert.ok(Math.abs(tip.forceN[0]-oracle.reactionN[0])<=.05);
 receipts.push({check:'optional native event alignment, signed first-contact force and exact accepted schedule',passed:true});
 await importProject(true);await page.locator('[data-rust-engine]').selectOption('RUST');await page.locator('text=Loading material library for this model…').waitFor({state:'hidden'});await click('[data-rust-review]');
 const alert=page.locator('[data-rust-panel] [role="alert"]');await alert.waitFor();assert.match(await alert.innerText(),/Missing OD|OD\/Wall|section/i);
 assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
 await page.locator('[data-rust-engine]').selectOption('EXISTING');assert.equal(await page.locator('[data-rust-engine]').inputValue(),'EXISTING');
 receipts.push({check:'missing OD/wall HOLD and default explicit legacy route remains selectable',passed:true});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'iso-rust-v13-browser.json'),JSON.stringify({receipts,wasmRequests,errors,external},null,2)+'\n');
 console.log('Rust V1.3 actual packaged UI PASS:',receipts);
}catch(error){
 await page.screenshot({path:path.join(out,'iso-rust-v13-failure.png')}).catch(()=>{});
 await writeFile(path.join(out,'iso-rust-v13-failure.txt'),await page.locator('body').innerText().catch(()=>String(error))).catch(()=>{});
 throw error;
}finally{await ctx.close();await browser.close();server.close();}
