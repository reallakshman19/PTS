import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
import {revealIsoControl} from './iso-hud-browser-controls.mjs';
import {fromIsoUxmlXml,parseIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-model-only-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const baseline=process.env.PTS_MODEL_BASELINE_ROOT?await startStaticServer(resolve(process.env.PTS_MODEL_BASELINE_ROOT)):null;
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipts=[];
const forbid=/\/(?:isoSolve(?:Job|Worker)|isoSolverPanel|isoSolverRegistry|isoSolverCompiler|isoRust(?:Run|Engine|Panel|Compare)|isoCii[^/]*(?:ReferenceView|ReferenceWorker|AutoWorker)|isoCyclicBilinear(?:View|Worker))\.js|\/rust-pipe-stress\/|\/precision-solvers\//;
async function cold(server){
 const p=await browser.newPage({viewport:{width:1366,height:768}});const req=new Set(),errors=[];p.on('request',r=>req.add(r.url()));p.on('pageerror',e=>errors.push(e.message));
 const start=Date.now();await p.goto('http://127.0.0.1:'+server.port+'/pipetools/',{waitUntil:'domcontentloaded'});const domMs=Date.now()-start;
 await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
 const cold={domMs,firstCatalogMs:Date.now()-start,initialRequests:req.size,initialJs:[...req].filter(x=>/\.js(?:[?#]|$)/.test(x)).length,initialIsoUi:[...req].filter(x=>x.includes('/iso3d/ui.js')).length,errors};await p.close();return cold;
}
async function author(viewport){
 const ctx=await browser.newContext({viewport,acceptDownloads:true});const p=await ctx.newPage();p.setDefaultTimeout(60000);
 const req=[],errors=[],workers=[],failed=[];p.on('request',r=>req.push(r.url()));p.on('pageerror',e=>errors.push(e.message));p.on('worker',w=>workers.push(w.url()));p.on('response',r=>{if(r.status()>=400&&r.url().startsWith('http://127.0.0.1:'))failed.push([r.status(),r.url()]);});p.on('dialog',d=>d.accept());
 const l=s=>p.locator(s).first(),fill=async(k,v)=>l('[data-proc="'+k+'"]').fill(String(v));
 const save=async(selector,name)=>{const d=p.waitForEvent('download');await (await revealIsoControl(l(selector))).click();await (await d).saveAs(out+'/'+name);return readFile(out+'/'+name,'utf8');};
 const tag=String(viewport.width);
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
  assert.equal(req.some(x=>x.includes('/iso3d/ui.js')),false);
  await selectBrowserModule(p,'3D Iso Draw');await l('#iso3d-svg').waitFor();
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();
  await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('2000');await l('[data-iso-add-leg]').click();
  await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('114.3');await l('[data-iso-spec-wt]').fill('6');await l('[data-iso-apply-manual-spec]').click();
  await l('[data-iso-open="process"]').click();await l('[data-iso-proc-sec="pt"]').click();
  for(const [k,v] of Object.entries({tOperate:70,tInstall:70,internalMPa:0,coldAllowableMPa:137.9,hotAllowableMPa:137.9,caseAllowableSource:'Independent analytical control'}))await fill(k,v);
  await l('[data-iso-proc-sec="fluid"]').click();for(const k of ['fluidDensityKgM3','insulationMm','insulationDensityKgM3','externalMPa'])await fill(k,0);
  await l('[data-iso-proc-sec="wall"]').click();await fill('allowableMPa',137.9);await l('[data-proc="material"]').selectOption({label:'Carbon Steel'});await l('[data-iso-apply-process]').click();
  await l('[data-iso-open="support"]').click();await l('[data-iso-sup-node]').selectOption('N1');await l('[data-iso-support-preset="ANCHOR"]').click();
  await l('[data-iso-open="review"]').click();
  await l('[data-iso-model-review]').waitFor();assert.match(await l('[data-iso-model-review]').innerText(),/No FEA/);
  await l('[data-iso-model-clash] button').click();await p.waitForFunction(()=>document.querySelector('[data-iso-model-clash]+output')?.textContent.includes('pieces covered'));
  assert.ok(workers.some(w=>w.includes('isoModelClashWorker.js')));
  assert.equal(await p.locator('[data-iso-open="solver"],[data-iso-open="results"],[data-iso-run-solve],[data-iso-solver-select],[data-iso-export-results]').count(),0);
  const colors=await l('[data-iso-color-mode]').locator('option').evaluateAll(os=>os.map(o=>o.value));assert.deepEqual(colors,['geometry','temp','temp2','pressure','material']);
  await l('[data-iso-color-mode]').selectOption('pressure');await l('[data-iso-legend="pressure"]').waitFor();
  assert.equal(await l('#iso3d-svg .iso-base-pipes > [data-seg-id] line').getAttribute('stroke'),'#38bdf8');
  const raw=await save('[data-iso-action="save-project"]',tag+'-project.json'),project=JSON.parse(raw);
  assert.equal(project.doc.segments.length,1);assert.deepEqual(project.doc.nodes.map(n=>[n.x,n.y,n.z]),[[0,0,0],[2000,0,0]]);
  assert.equal(project.doc.nodes[0].restraint,'ANCHOR');assert.equal(project.doc.segments[0].material,'Carbon Steel');
  const xml=await save('[data-iso-action="export-project-uxml"]',tag+'-native.uxml');assert.ok(xml.includes('114.3'));
  const svg=await save('[data-iso-action="export-svg"]',tag+'-complete.svg');assert.match(svg,/data-seg-id="S1"/);
  await p.screenshot({path:out+'/'+tag+'-review.png'});
  // A solver-looking field in an old file cannot activate analysis, and the
  // receiver must still get original stored model and engineering inputs.
  const old={...project,solverMode:'spatial-frame-3d',job:{status:'DONE',result:{ok:true,status:'PASSED'}},overlay:{colorMode:'stress'}};
  await l('input[data-iso-uxml-file]').setInputFiles({name:'old-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))});
  await p.waitForFunction(()=>document.body.innerText.includes('Opened old-project.json'));
  assert.equal(await p.locator('[data-iso-run-solve],.iso-result-summary').count(),0);
  const reopened=JSON.parse(await save('[data-iso-action="save-project"]',tag+'-reopened.json'));
  assert.deepEqual(reopened.doc.nodes,project.doc.nodes);assert.deepEqual(reopened.doc.segments,project.doc.segments);assert.equal(reopened.solverMode,'spatial-frame-3d');
  if(viewport.width===1366){
    await l('[data-iso-open="support"]').click();await l('[data-iso-sup-node]').selectOption('N2');
    await p.getByText('Combined and specialty supports',{exact:true}).click();await l('[data-iso-support-preset="FRICTION_SHOE"]').click();
    await l('[data-sup="gapMm"]').fill('0');await l('[data-sup="frictionCoefficient"]').fill('0.2');await l('[data-sup="normalStiffnessNPerMm"]').fill('1000');await l('[data-iso-save-support]').click();
    const shoe=JSON.parse(await save('[data-iso-action="save-project"]',tag+'-shoe.json'));
    const face=shoe.doc.nodes.find(n=>n.id==='N2').meta.contacts[0];assert.deepEqual([face.axis,face.sign,face.gapMm,face.frictionCoefficient,face.normalStiffnessNPerMm],['z',1,0,.2,1000]);
    // Explicit imported kt is a handover property even where the contact edit
    // uses only the compact support UI.
    face.tangentialStiffnessNPerMm=2500;
    for(const sign of [1,-1]){
      face.sign=sign;
      await l('input[data-iso-uxml-file]').setInputFiles({name:'shoe-'+sign+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(shoe))});
      await p.waitForFunction(sign=>document.body.innerText.includes('Opened shoe-'+sign+'.json'),sign);
      const exchange=await save('[data-iso-action="export-uxml"]',tag+'-shoe-'+sign+'.uxml');
      const graph=parseIsoUxmlGraph(exchange),rest=fromIsoUxmlXml(exchange).nodes.find(n=>n.meta?.contacts?.length).meta.contacts[0];
      assert.deepEqual([rest.sign,rest.tangentialStiffnessNPerMm],[sign,2500]);
      if(sign<0){
        assert.equal(graph.adapter.kind,'ISO3D_ROUNDTRIP_ADAPTER');await l('[data-iso-open="review"]').click();await p.getByText(/Friction shoe at N2 faces above the pipe/).waitFor({state:'attached'});
        await l('[data-iso-open="support"]').click();await l('[data-iso-sup-node]').selectOption('N2');
        assert.equal(await l('[data-sup="reactionSign"]').inputValue(),'-1');
        await l('[data-sup="reactionSign"]').selectOption('1');
        await l('[data-iso-save-support]').click();
        const repaired=JSON.parse(await save('[data-iso-action="save-project"]',tag+'-shoe-repaired.json')).doc.nodes.find(n=>n.id==='N2').meta.contacts[0];
        assert.deepEqual([repaired.sign,repaired.gapMm,repaired.frictionCoefficient,repaired.normalStiffnessNPerMm,repaired.tangentialStiffnessNPerMm],[1,0,.2,1000,2500]);
      }
    }
  }
  // Actual packaged input, native download, unrelated replacement, re-open and source re-export.
  // Keep the original fixture and native project comparisons distinct.
  if(viewport.width===1366){
    const rawWt=await readFile(resolve('pipetools/data/samples/WT01_C2.uxml'),'utf8');
    const physical=parseIsoUxmlGraph(rawWt),keys=['components','anchors','ports','segments','supports'];
    const upload=async(name,mime,bytes)=>l('input[data-iso-uxml-file]').setInputFiles({name,mimeType:mime,buffer:Buffer.from(bytes)});
    const count=n=>p.waitForFunction(n=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===n,n);
    await upload('WT01_C2.uxml','application/xml',rawWt);await count(39);
    const initial=JSON.parse(await save('[data-iso-action="save-project"]',tag+'-wt01-before.json')).doc;
    assert.deepEqual(keys.map(k=>initial.sourceMap.graph[k].length),[36,69,55,32,11]);
    assert.equal(initial.importWarnings.length,3);
    const wtNative=await save('[data-iso-action="export-project-uxml"]',tag+'-wt01-native.uxml');
    const decoded=fromIsoUxmlXml(wtNative);
    for(const k of keys)assert.deepEqual(decoded.sourceMap.graph[k],physical[k]);
    assert.deepEqual(decoded.importWarnings,initial.importWarnings);
    await upload('other-project.json','application/json',raw);await count(1);
    await upload('WT01-native.uxml','application/xml',wtNative);await count(39);
    const after=JSON.parse(await save('[data-iso-action="save-project"]',tag+'-wt01-after.json')).doc;
    assert.deepEqual(after.nodes,initial.nodes);assert.deepEqual(after.segments,initial.segments);
    assert.deepEqual(after.sourceMap,initial.sourceMap);assert.deepEqual(after.importWarnings,initial.importWarnings);
    const sourceXml=await save('[data-iso-action="export-uxml"]',tag+'-wt01-source.uxml');
    const exchanged=parseIsoUxmlGraph(sourceXml);
    for(const k of keys)assert.deepEqual(exchanged[k],physical[k]);
    assert.deepEqual(fromIsoUxmlXml(sourceXml).importWarnings,initial.importWarnings);
    await p.screenshot({path:out+'/'+tag+'-wt01-reopened.png'});
    receipts.push({viewport,wt01NativeCustody:true,sourceCounts:keys.map(k=>exchanged[k].length),warnings:initial.importWarnings});
  }
  assert.equal(req.filter(x=>forbid.test(x)).length,0);assert.equal(workers.filter(x=>forbid.test(x)).length,0);
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);receipts.push({viewport,requests:new Set(req).size,workers,solverDispatchRequests:0,errors,failed,colors,modelPreserved:true});
 }finally{await ctx.close();}
}
try{
 if(baseline)receipts.push({baselineCold:await cold(baseline)});
 receipts.push({modelOnlyCold:await cold(site)});
 for(const [width,height] of [[1366,768],[390,844]]){if(!process.env.ISO_MODEL_VIEWPORT||Number(process.env.ISO_MODEL_VIEWPORT)===width)await author({width,height});}
}finally{
 await writeFile(out+'/receipts.json',JSON.stringify(receipts,null,2));await browser.close();site.server.close();baseline?.server.close();
}
console.log(JSON.stringify(receipts,null,2));
