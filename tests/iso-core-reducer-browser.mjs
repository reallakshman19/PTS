import assert from 'node:assert/strict';
import { mkdir,writeFile,readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer,selectBrowserModule } from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-core-reducer-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH, downloadsPath:out,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const l=s=>p.locator(s).first();p.setDefaultTimeout(60000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
if(process.env.ISO_EVIDENCE_NATIVE_DOWNLOAD!=='1')await p.addInitScript(()=>{
  // Read-only evidence tap: preserve the actual Save Project Blob in restricted browsers.
  // No state injection, UI modification, substitute exporter, nor model creation.
  const original=URL.createObjectURL;
  window.__isoEvidenceBlobs=[];
  URL.createObjectURL=function(blob){
    if(blob instanceof Blob)window.__isoEvidenceBlobs.push(blob);
    return original.call(this,blob);
  };
});
const save=async tag=>{
  if(process.env.ISO_EVIDENCE_NATIVE_DOWNLOAD==='1'){
    const pending=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();
    await(await pending).saveAs(out+'/'+tag+'.json');
    return JSON.parse(await readFile(out+'/'+tag+'.json','utf8')).doc;
  }
  const before=await p.evaluate(()=>window.__isoEvidenceBlobs.length);
  await l('[data-iso-action="save-project"]').click();
  await p.waitForFunction(n=>window.__isoEvidenceBlobs.length>n,before);
  const raw=await p.evaluate(()=>window.__isoEvidenceBlobs.at(-1).text());
  await writeFile(out+'/'+tag+'.json',raw);return JSON.parse(raw).doc;
};
const leg=async (axis,len)=>{
  await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption(axis);
  await l('[data-iso-range-len]').fill(String(len));await l('[data-iso-add-leg]').click();
};
const pick=async id=>{
  await l('[data-iso-mode="PICK"]').click();await l('[data-iso-action="fit"]').click();
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const point=await l('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="'+id+'"]').evaluate(el=>{
    const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
  });await p.mouse.click(point.x,point.y);
};
try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
  await selectBrowserModule(p,'3D Iso Draw');
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await leg('+X',152);
  await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('219.1');
  await l('[data-iso-spec-wt]').fill('8.18');await l('[data-iso-apply-manual-spec]').click();
  const straight=await save('straight');
  assert.deepEqual(straight.nodes.map(n=>[n.id,n.x,n.y,n.z]),[['N1',0,0,0],['N2',152,0,0]]);
  await l('[data-iso-comp="REDUCER"]').click();await l('[data-iso-convert-seg="inline"]').click();
  await l('.iso-match-count').waitFor();
  for(const [key,value] of [['subtype','CONCENTRIC'],['nps','8'],['npsBranch','6'],['schedule','40']]){
    const input=l('[data-iso-catalog-filter="'+key+'"]');
    if(await input.locator('option').evaluateAll((rows,v)=>rows.some(o=>o.value===v),value).catch(()=>false))await input.selectOption(value);
  }
  const row=l('[data-iso-pick-row="REDUCER|CONCENTRIC|NPS8|NPS6|SCH40"]');
  await row.waitFor();await row.click();
  await p.screenshot({path:out+'/01-native-reducer-preview.png'});
  await l('[data-iso-placement-apply]').click();
  const reducer=await save('reducer');
  assert.equal(reducer.segments.length,1);assert.equal(reducer.segments[0].type,'REDUCER');
  // Independent raw reducer table dimensions: 8-inch row OD 219,
  // 6-inch row OD 168, 8→6 H=152; PIPE40 wall values 8.18 and 7.11.
  assert.deepEqual([reducer.segments[0].diameter,reducer.segments[0].thickness,
    reducer.segments[0].meta.outletOdMm,reducer.segments[0].meta.outletWallMm],[219,8.18,168,7.11]);
  await pick('N1');await leg('-X',1000);const inlet=await save('inlet');
  await p.screenshot({path:out+'/02-inlet-extension.png'});
  await pick('N2');await leg('+X',500);const outlet=await save('outlet');
  await p.screenshot({path:out+'/03-outlet-extension.png'});
  const origin=reducer.segments[0],large=inlet.segments[1],small=outlet.segments[2];
  const records={browser:await browser.version(),transport:process.env.ISO_EVIDENCE_NATIVE_DOWNLOAD==='1'?'native-browser-download':'actual-UI-export-blob',errors,source:[origin.diameter,origin.thickness,origin.meta.outletOdMm,origin.meta.outletWallMm],
    inlet:{actual:[large.startNodeId,large.endNodeId,large.diameter,large.thickness],expected:['N1','N3',219,8.18]},
    outlet:{actual:[small.startNodeId,small.endNodeId,small.diameter,small.thickness],expected:['N2','N4',168,7.11]}};
  await writeFile(out+'/receipt.json',JSON.stringify(records,null,2));
  assert.deepEqual(records.inlet.actual,records.inlet.expected);assert.deepEqual(records.outlet.actual,records.outlet.expected);
}catch(e){
  await p.screenshot({path:out+'/failure.png'}).catch(()=>{});
  await writeFile(out+'/failure.txt',String(e)+'\n'+await p.locator('body').innerText()).catch(()=>{});
  throw e;
}finally{await browser.close();site.server.close();}
