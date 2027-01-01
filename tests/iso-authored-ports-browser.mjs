import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
import {pressIsoControl} from './iso-hud-browser-controls.mjs';
import {parseIsoUxmlGraph,fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-authored-ports-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,downloadsPath:out,args:['--no-sandbox','--disable-dev-shm-usage','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const axes=process.env.ISO_PORT_AXIS?[process.env.ISO_PORT_AXIS]:['+X','-X'];
const receipts=[];
const svg='#iso3d-svg',hud='[data-iso-compact-hud]',apply='[data-iso-compact-apply]';
const type='button[data-iso-compact-type',row='button[data-iso-compact-row';
async function journey(axis){
 const sign=axis==='-X'?-1:1,tag=axis==='-X'?'negative':'positive',ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(25000);
 const l=s=>p.locator(s).first(),press=s=>pressIsoControl(p,s,false);
 const capture=async(key,file)=>{
  const dest=out+'/'+tag+'-'+file;
  if(process.env.ISO_EVIDENCE_NATIVE_DOWNLOAD==='1'){
    const pending=p.waitForEvent('download');await press('[data-iso-action="'+key+'"]');await(await pending).saveAs(dest);return readFile(dest,'utf8');
  }
  const count=await p.evaluate(()=>window.__isoEvidenceBlobs.length);
  await press('[data-iso-action="'+key+'"]');await p.waitForFunction(n=>window.__isoEvidenceBlobs.length>n,count);
  const raw=await p.evaluate(()=>window.__isoEvidenceBlobs.at(-1).text());await writeFile(dest,raw);return raw;
 };
 const save=async name=>JSON.parse(await capture('save-project',name+'.json')).doc;
 const leg=async(length)=>{await press('[data-iso-mode="DRAW"]');await l('[data-iso-route-direction]').selectOption(axis);await l('[data-iso-range-len]').fill(String(length));await press('[data-iso-add-leg]');};
 const pick=async id=>{await press('[data-iso-mode="PICK"]');await press('[data-iso-action="fit"]');await press(svg+' circle[data-iso-hit="node"][data-iso-hit-id="'+id+'"]');};
 const choose=async (key,value)=>{
  const btn=l('button[data-iso-compact-'+key+'="'+value+'"]');
  if(await btn.count())await btn.click();else await l('select[data-iso-compact-'+key+']').selectOption(value);
 };
 const place=async(id,family,kind,rowId,label)=>{
  await pick(id);await press('[data-iso-bubble="rigids"]');await press('[data-iso-bubble-type="'+family+'"]');
  await l(hud+' [data-iso-compact-type]').waitFor();
  await choose('type',kind);await choose('row',rowId);
  await l(svg+' [data-iso-placement-preview]').waitFor();
  assert.equal(await l(apply).getAttribute('aria-label'),label);assert.ok(await l(apply).isEnabled());
  await p.screenshot({path:out+'/'+tag+'-'+family+'-preview.png',timeout:60000});
  await press(apply);await l(hud).waitFor({state:'hidden'});
 };
 const pos=n=>[n.x,n.y,n.z];
 await p.addInitScript(()=>{const original=URL.createObjectURL;window.__isoEvidenceBlobs=[];URL.createObjectURL=function(b){if(b instanceof Blob)window.__isoEvidenceBlobs.push(b);return original.call(this,b);};});
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
  await selectBrowserModule(p,'3D Iso Draw');await l(svg).waitFor();
  await press('[data-iso-open="settings"]');await l('[data-iso-default-pipe-class]').selectOption('600');
  await press('[data-iso-strip] [data-iso-toggle-edit-mode]');await leg(1800);
  await press('[data-iso-open="spec"]');await l('[data-iso-spec-od]').fill('273.05');await l('[data-iso-spec-wt]').fill('15.09');await l('[data-iso-spec-sch]').fill('80');await press('[data-iso-apply-manual-spec]');
  await leg(1200);
  const before=await save('blank-authored');
  assert.deepEqual(before.nodes.map(pos),[[0,0,0],[sign*1800,0,0],[sign*3000,0,0]]);
  await place('N3','VALVE','GATE','VALVE|GATE|FLANGED|NPS10|CL600|RF','Add valve');
  const withValve=await save('valve'),valve=withValve.segments.find(s=>s.type==='VALVE');
  const valveEnd=withValve.nodes.find(n=>n.id===valve.endNodeId);
  assert.deepEqual(pos(valveEnd),[sign*(3000+787),0,0]);
  assert.deepEqual([valve.meta.facing,valve.meta.endType,valve.meta.classRating],['RF','FLANGED','600']);
  await place(valve.endNodeId,'FLANGE','WN','FLANGE|WN|NPS10|CL600|METRIC','Add flange');
  const withFlange=await save('flange'),flange=withFlange.segments.find(s=>s.type==='FLANGE');
  const face=withFlange.nodes.find(n=>n.id===flange.startNodeId),far=withFlange.nodes.find(n=>n.id===flange.endNodeId);
  assert.deepEqual(pos(face),pos(valveEnd));assert.deepEqual(pos(far),[sign*(3000+787+152),0,0]);
  assert.deepEqual([flange.meta.facing,flange.meta.subtype,flange.meta.classRating],['RF','WN','600']);
  const faceDisplay=await l(svg+' [data-seg-id="'+flange.id+'"] [data-iso-flange-face]').getAttribute('data-iso-flange-face');
  const native=await capture('export-project-uxml','native.uxml');
  const nativeDoc=fromIsoUxmlXml(native);
  const exchange=await capture('export-uxml','exchange.uxml'),comp=parseIsoUxmlGraph(exchange).components.find(c=>c.id===flange.id);
  const result={axis,tag,expectedMatingNode:valve.endNodeId,actualMatingNode:flange.meta.flangeMatingNodeId??null,
    faceDisplay,actualRawRole:comp.rawAttributes.flangeMatingFace??null,expectedRole:'EP1',physicalPoints:[pos(face),pos(far)],errors,
    nativeReopenExact:JSON.stringify(nativeDoc.nodes)===JSON.stringify(withFlange.nodes)&&JSON.stringify(nativeDoc.segments)===JSON.stringify(withFlange.segments)};
  receipts.push(result);await writeFile(out+'/receipt.json',JSON.stringify(receipts,null,2));
  await p.screenshot({path:out+'/'+tag+'-WN-final.png',timeout:60000});
  assert.equal(result.actualMatingNode,result.expectedMatingNode);assert.equal(faceDisplay,'start');assert.equal(result.actualRawRole,'EP1');
  assert.equal(result.nativeReopenExact,true);assert.deepEqual(errors,[]);
  await p.locator('input[data-iso-uxml-file]').setInputFiles({name:tag+'-native.uxml',mimeType:'application/xml',buffer:Buffer.from(native)});
  await p.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===4);
  const reopened=await save('reopened');assert.deepEqual(reopened.nodes,withFlange.nodes);assert.deepEqual(reopened.segments,withFlange.segments);
 }catch(e){await p.screenshot({path:out+'/'+tag+'-failure.png',timeout:60000}).catch(()=>{});await writeFile(out+'/'+tag+'-failure.txt',String(e)+'\n'+await p.locator('body').innerText()).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
try{for(const axis of axes)await journey(axis);}finally{await browser.close();site.server.close();}
