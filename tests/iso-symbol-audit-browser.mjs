import assert from 'node:assert/strict';import {parseIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';import {chromium} from 'playwright';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-symbol-audit-evidence');await mkdir(out,{recursive:true});const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipts=[];
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));const l=s=>p.locator(s).first();
 const save=async tag=>{const q=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await q).saveAs(out+'/'+width+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+width+'-'+tag+'.json','utf8'));};
 const measure=()=>p.evaluate(()=>{
  const svg=document.querySelector('#iso3d-svg'),r=svg.getBoundingClientRect(),rect=el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};};
  const within=b=>b.x+b.w>r.left&&b.x<r.right&&b.y+b.h>r.top&&b.y<r.bottom;
  const overlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  const marks=[...svg.querySelectorAll('.iso-base-pipes [class^="iso-cad-"],.iso-node > .iso-cad-tee,.iso-node > .iso-cad-olet,.iso-support-glyph[data-node-support]')].map(el=>({id:el.closest('[data-seg-id]')?.dataset.segId??el.closest('[data-node-id]')?.dataset.nodeId??el.dataset.nodeSupport,kind:el.dataset.isoSupportKind??el.classList[0],valve:el.querySelector('[data-iso-valve-symbol]')?.dataset.isoValveSymbol,flange:el.dataset.isoFlangeSymbol,flangeFace:el.dataset.isoFlangeFace,valveEndSource:el.dataset.isoValveEndSource,reducer:el.dataset.isoReducerSymbol,reducerBasis:el.dataset.isoReducerBasis,side:[...el.querySelectorAll('[data-iso-side]')].map(x=>({side:x.dataset.isoSide,gap:x.dataset.isoGap})),bbox:rect(el)}));
  const labels=[...svg.querySelectorAll('.iso-scene-labels text')].map(el=>({text:el.textContent,bbox:rect(el)})).filter(x=>within(x.bbox));
  const visible=marks.filter(x=>within(x.bbox));
  return {svg:rect(svg),pieces:svg.querySelectorAll('[data-seg-id]').length,nodes:svg.querySelectorAll('[data-node-id]').length,compactPorts:[...svg.querySelectorAll('[data-iso-source-port-compact]')].map(e=>({id:e.closest('[data-node-id]').dataset.nodeId,visualRadius:Number(e.getAttribute('r')),hitRadius:Number(e.previousElementSibling?.getAttribute('r'))})),marks,visibleMarks:visible.length,visibleLabels:labels.length,
    overlappingLabels:labels.filter((l,i)=>labels.some((o,j)=>i!==j&&overlap(l.bbox,o.bbox))).length,
    labelMarkOverlaps:labels.filter(l=>visible.some(m=>overlap(l.bbox,m.bbox))).length,
    minLabelHeight:labels.length?Math.min(...labels.map(l=>l.bbox.h)):null};
 });
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');
  const chooser=p.waitForEvent('filechooser');await l('[data-iso-action="import-uxml"]').click();await(await chooser).setFiles(resolve('pipetools/data/samples/WT01_C2.uxml'));await p.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===39);
  for(const d of await p.locator('dialog[open]').all()){const close=d.getByRole('button',{name:/close|cancel|later/i}).first();if(await close.count())await close.click();else await p.keyboard.press('Escape');}
  await l('[data-iso-action="fit"]').click();await p.waitForTimeout(200);
  const before=await save('before');const defaultView=await measure();await p.screenshot({path:out+'/'+width+'-fit.png'});
  const baseline=process.env.ISO_SYMBOL_BASELINE_DIR;
  if(baseline){
   const old=JSON.parse(await readFile(resolve(baseline,width+'-before.json'),'utf8'));assert.deepEqual(before.doc.nodes,old.doc.nodes);assert.deepEqual(before.doc.segments,old.doc.segments);assert.deepEqual(before.doc.sourceMap,old.doc.sourceMap);
   const baseReceipt=JSON.parse(await readFile(resolve(baseline,'receipt.json'),'utf8')).find(x=>x.width===width);
   const sides=m=>m.filter(x=>x.side.length).map(x=>({id:x.id,side:x.side})).sort((a,b)=>a.id.localeCompare(b.id));assert.deepEqual(sides(defaultView.marks),sides(baseReceipt.defaultView.marks));
  }
   assert.ok(defaultView.compactPorts.length>0);assert.ok(defaultView.compactPorts.every(x=>x.visualRadius<x.hitRadius&&x.hitRadius>=5.5));
   const marks=defaultView.marks;
   assert.equal(marks.find(m=>m.id==='S17').flange,'single-wn');assert.equal(marks.find(m=>m.id==='S17').flangeFace,'end');
   assert.equal(marks.find(m=>m.id==='S21').flange,'single-wn');assert.equal(marks.find(m=>m.id==='S21').flangeFace,'start');
   assert.equal(marks.find(m=>m.id==='S19').valveEndSource,'flanged');assert.equal(marks.find(m=>m.id==='S13').reducerBasis,'declared');
   assert.equal(marks.filter(m=>m.side.length||['ANCHOR','SPRING'].includes(m.kind)).length,11);
  const labelMenu=l('[data-iso-label-menu] summary');await labelMenu.click();
  for(const k of ['node','nodeName','section','support','length']){const field=l('[data-iso-label-field="'+k+'"]');if(!await field.isChecked())await field.click();}
  await labelMenu.click();await p.waitForTimeout(200);const allLabels=await measure();await p.screenshot({path:out+'/'+width+'-labels.png'});
  await l('[data-iso-zoom="in"]').click();await l('[data-iso-zoom="in"]').click();await p.waitForTimeout(200);const zoom=await measure();await p.screenshot({path:out+'/'+width+'-zoom.png'});
  {
   await l('[data-iso-action="fit"]').click();if(!await l('#iso-left-explorer').isVisible())await l('[data-iso-explorer-toggle]').click();
   await l('[data-iso-explorer-filter="fittings"]').click();await l('[data-iso-explorer-search]').fill('S17');
   const flange=l('[data-iso-explorer-kind="segment"][data-iso-explorer-id="S17"]');assert.match(await flange.innerText(),/WN/);await flange.click();
   assert.match(await l('[data-iso-symbol-detail]').innerText(),/Source mating face: end \(EP2\)/);await p.screenshot({path:out+'/'+width+'-source-face.png'});
  }
  const download=async(action,tag)=>{const q=p.waitForEvent('download');await l('[data-iso-action="'+action+'"]').click();await(await q).saveAs(out+'/'+width+'-'+tag);return readFile(out+'/'+width+'-'+tag,'utf8');};
  const svg=await download('export-svg','complete.svg');assert.equal([...svg.matchAll(/data-seg-id="([^"]+)"/g)].length,39);assert.match(svg,/data-iso-flange-symbol="single-wn" data-iso-flange-face="end"/);assert.match(svg,/data-iso-flange-symbol="single-wn" data-iso-flange-face="start"/);assert.match(svg,/data-iso-valve-end-source="flanged"/);
  const exchange=parseIsoUxmlGraph(await download('export-uxml','source.uxml'));const archived=exchange.sources?.find(x=>x.id==='original-exchange'&&typeof x.sourceText==='string');const source=archived?parseIsoUxmlGraph(archived.sourceText):exchange;
  const sourceFaces=source.components.filter(x=>x.type==='FLANGE').map(x=>x.rawAttributes?.flangeMatingFace).sort();assert.deepEqual(sourceFaces,['EP1','EP2']);
  assert.deepEqual(source.supports.map(x=>x.id).sort(),before.doc.sourceMap.graph.supports.map(x=>x.id).sort());
  const after=await save('after');assert.deepEqual(after.doc.nodes,before.doc.nodes);assert.deepEqual(after.doc.segments,before.doc.segments);assert.deepEqual(after.doc.sourceMap,before.doc.sourceMap);assert.deepEqual(errors,[]);
  receipts.push({width,height,defaultView,allLabels,zoom,modelExact:true,sourceExchangeFaceCount:sourceFaces.length,sourceSupportCount:source.supports.length,nativeSvgMembers:39,errors});
 }finally{await ctx.close();}
}
try{await run(1440,900);await run(390,844);}finally{await writeFile(out+'/receipt.json',JSON.stringify(receipts,null,2));await browser.close();site.server.close();}
console.log(JSON.stringify(receipts.map(r=>({width:r.width,default:{visibleMarks:r.defaultView.visibleMarks,visibleLabels:r.defaultView.visibleLabels,overlappingLabels:r.defaultView.overlappingLabels,labelMarkOverlaps:r.defaultView.labelMarkOverlaps},all:{visibleMarks:r.allLabels.visibleMarks,visibleLabels:r.allLabels.visibleLabels,overlappingLabels:r.allLabels.overlappingLabels,labelMarkOverlaps:r.allLabels.labelMarkOverlaps},zoom:{visibleMarks:r.zoom.visibleMarks,visibleLabels:r.zoom.visibleLabels,overlappingLabels:r.zoom.overlappingLabels,labelMarkOverlaps:r.zoom.labelMarkOverlaps},modelExact:r.modelExact}))));
