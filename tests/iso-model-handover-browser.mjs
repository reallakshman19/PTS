import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startStaticServer} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-model-only-evidence'),runtime=process.env.ISO_ANALYSIS_RUNTIME_ROOT;
if(!runtime)throw Error('Supply exact verified Simplified Analysis runtime root.');
await mkdir(out,{recursive:true});
const source=JSON.parse(await readFile(out+'/1366-project.json','utf8'));
const srv=await startStaticServer(resolve(runtime)),browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),rows=[],errors=[],failed=[];
const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&r.url().startsWith('http://127.0.0.1:'))failed.push([r.status(),r.url()])});
const l=s=>p.locator(s).first();
const download=async(selector,file)=>{let d=p.waitForEvent('download');await l(selector).click();await (await d).saveAs(out+'/'+file);return JSON.parse(await readFile(out+'/'+file,'utf8'));};
try{
 await p.goto('http://127.0.0.1:'+srv.port+'/pipetools/index.html');
 await l('#iso3d-svg').waitFor();await l('input[data-iso-uxml-file]').setInputFiles(out+'/1366-project.json');
 await p.waitForFunction(()=>document.body.innerText.includes('Opened 1366-project.json'));
 const received=await download('[data-iso-action="save-project"]','sa-received.json');
 assert.deepEqual(received.doc.nodes,source.doc.nodes);assert.deepEqual(received.doc.segments,source.doc.segments);
 await l('[data-iso-open="solver"]').click();await l('[data-analysis-mode="spatial-frame-3d"]').click();assert.equal(await l('[data-iso-run-solve]').isEnabled(),true);
 await l('[data-iso-run-solve]').click();await p.locator('[data-iso-cancel-solve]').waitFor({state:'detached',timeout:60000});await l('.iso-result-summary').waitFor({timeout:60000});
 const r=await download('[data-iso-export-results]','sa-handover-results.json');
 assert.equal(r.result.status,'CALCULATED');assert.equal(r.raw.solverId,'spatial-frame-3d');
 const result=r.raw.raw.results,D=114.3,t=6,L=2000,E=29.5e6*.006894757293168361,
  A=Math.PI*(D**2-(D-2*t)**2)/4,I=Math.PI*(D**4-(D-2*t)**4)/64,m=A*L*1e-9*7850,W=m*9.80665;
 const root=result.nodeResults.N1,tip=result.nodeResults.N2;
 for(const [q,a,e] of [['mass kg',result.totalMassKg,m],['root Fz N',root.reaction[2],W],['root My Nmm',root.reaction[4],-W*L/2],['tip Uz mm',tip.displacement[2],-W*L**3/(8*E*I)],['tip Ry rad',tip.displacement[4],W*L**2/(6*E*I)],['root stress MPa',result.elementResults.S1.sectionRecovery.sections[0].nominalEquivalentStressMPa,W*L/2*D/(2*I)]]){
  const errorPct=100*Math.abs((a-e)/e);assert.ok(errorPct<.01,q);rows.push({quantity:q,actual:a,expected:e,errorPct});}
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);await p.screenshot({path:out+'/sa-handover-solve.png'});
}finally{await writeFile(out+'/sa-handover-receipt.json',JSON.stringify({rows,errors,failed},null,2));await browser.close();srv.server.close();}
console.log(JSON.stringify(rows,null,2));
