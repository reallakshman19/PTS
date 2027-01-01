import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {matchIsoProjection} from './iso-paired-viewport-ready.mjs';
const n=Number(process.env.ISO_VIEWPORT_MEMBERS??2400),out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-viewport-evidence');
if(!process.env.ISO_STAGE_URL&&!process.env.ISO_VIEWPORT_PAIR_URL)throw Error('Set packaged ISO_STAGE_URL or paired ISO_VIEWPORT_PAIR_URL');
await mkdir(out,{recursive:true});
const nodes=[],segments=[],cols=60;
for(let i=0;i<n;i++){
 const a='N'+(2*i+1),b='N'+(2*i+2),x=(i%cols)*1600,y=Math.floor(i/cols)*2200;
 nodes.push({id:a,x,y,z:0,meta:{}},{id:b,x:x+1100,y,z:0,meta:{}});
 const [diameter,thickness]=[[114.3,6],[60.3,3.91],[219.1,8.18]][i%3];
 segments.push({id:'S'+(i+1),startNodeId:a,endNodeId:b,type:i===1?'VALVE':'PIPE',diameter,thickness,material:i%2?'Carbon Steel':'Stainless Steel',meta:i===1?{subtype:'GATE',endType:'FLANGED'}:{}});
}
const doc={schema:'pipetools-iso3d-sketch/v1',unit:'mm',nextNodeSeq:nodes.length+1,nextSegSeq:segments.length+1,nodes,segments,activeNodeId:'N1',selectedNodeId:null,selectedSegmentId:null,activeDefaults:{diameter:null,thickness:null,schedule:null,catalogRowId:null,material:null,process:{}},history:{past:[],future:[]}};
const file=out+'/fixture.json';
await writeFile(file,JSON.stringify({schema:'pipetools-iso3d-project/v1',doc,drawingUpAxis:'Z',solverMode:'AUTO'}));
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results={},pages={},svg={},errors=[];
let frozenBlankView=null;
try{
const sides=process.env.ISO_STAGE_URL?['candidate']:['baseline','candidate'];
for(const side of sides){
 const p=pages[side]=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 results[side]={phase:'loading'};
 let materialLoaderUrl=null;
 p.on('response',response=>{if(new URL(response.url()).pathname.endsWith('/isoMaterialLoader.js')&&response.ok())materialLoaderUrl=response.url();});
 p.on('pageerror',e=>errors.push(side+':'+e.message));await p.goto(process.env.ISO_STAGE_URL??process.env.ISO_VIEWPORT_PAIR_URL+'/'+side+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
 await p.locator('[data-module="3D Iso Draw"]').click();
 await p.locator('#iso3d-svg').waitFor();
 if(side==='baseline')frozenBlankView=await matchIsoProjection(p,null);
 else if(frozenBlankView)await matchIsoProjection(p,frozenBlankView);
 const ch=p.waitForEvent('filechooser');
 await p.locator('[data-iso-action="import-uxml"]').first().click();await (await ch).setFiles(file);
 await p.waitForFunction(n=>document.querySelector('#iso3d-canvas-host')._isoProj?.segProj.length===n,n,{timeout:120000});
 // The frozen preimage replaces its entire HUD when the imported model's material
 // shard finishes loading. Wait for the *existing* revision-stamped module to
 // report READY, then for its render to settle; never retry a lost selection.
 // The fixture has declared materials and no override, so its only shard is 3.
 results[side].phase='material-readiness';
 assert.ok(materialLoaderUrl,side+' material loader was not requested');
 await p.waitForFunction(async url=>(await import(url)).isoMaterialPackStatus('3')==='READY',materialLoaderUrl,{timeout:60000});
 await p.waitForFunction(async()=>{
  const select=document.querySelector('[data-iso-color-mode]');
  if(!select)return false;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  return select.isConnected&&select===document.querySelector('[data-iso-color-mode]');
 },null,{timeout:20000});
 results[side].phase='pressure-selection';
 await p.locator('[data-iso-color-mode]').selectOption('pressure');
 await p.locator('[data-iso-legend="pressure"]').waitFor({timeout:20000});
 await p.waitForFunction(()=>document.querySelector('#iso3d-svg .iso-base-pipes > [data-seg-id] line')?.getAttribute('stroke')==='#64748b',null,{timeout:20000});
 const read=()=>p.evaluate(()=>{const h=document.querySelector('#iso3d-canvas-host');return{receipt:h._isoCullingReceipt,projected:h._isoProj.segProj.length,nodes:h._isoProj.nodeProj.size,rendered:h.querySelectorAll('.iso-base-pipes > [data-seg-id]').length,view:h._isoProj.view}});
 results[side]={phase:'ready',materialPack:'3 READY',initial:await read(),zoom:[],initialVisibleIds:await p.evaluate(()=>[...document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]')].map(g=>g.dataset.segId))};
 for(let i=0;i<6;i++){
  const t=Date.now();await p.locator('[data-iso-zoom="in"]').click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));results[side].zoom.push({...await read(),ms:Date.now()-t});
 }
 await p.mouse.move(0,0);await p.locator('#iso3d-svg').screenshot({path:out+'/'+side+'-zoom.png',timeout:60000});
 svg[side]=await p.evaluate(async()=>{const {serializeIsoCanvasSvg}=await import('./js/iso3d/isoSvgDownload.js');return serializeIsoCanvasSvg(document.querySelector('#iso3d-svg'))});
 await writeFile(out+'/'+side+'.svg',svg[side]);console.log(side,JSON.stringify(results[side]));
}
if(results.baseline)assert.equal(results.baseline.zoom.at(-1).rendered,n);
assert.ok(results.candidate.zoom.at(-1).rendered<n);
assert.equal(results.candidate.zoom.at(-1).projected,n);
assert.equal(results.candidate.zoom.at(-1).nodes,n*2);
if(svg.baseline)assert.equal(svg.baseline,svg.candidate,'complete SVG serialization must be exact');
assert.equal((svg.candidate.match(/data-seg-id="/g)||[]).length,n);
assert.equal((svg.candidate.match(/class="iso-node" data-node-id="/g)||[]).length,n*2);
assert.ok(await pages.candidate.locator('#iso3d-svg [data-seg-id="S2"] .iso-cad-valve').count(),'off-screen complex fitting is preserved');
const visible=(page,onlyId=null)=>page.evaluate(onlyId=>{
 const result=[];
 for(const g of document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]')){
  if(g.dataset.segId==='S2'||onlyId&&g.dataset.segId!==onlyId)continue;
  const l=g.querySelector('line');if(!l?.getTotalLength)continue;
  for(const f of [.5,.35,.65]){const pt=l.getPointAtLength(l.getTotalLength()*f).matrixTransform(l.getScreenCTM());const h=document.elementFromPoint(pt.x,pt.y)?.closest('[data-iso-hit]');if(h?.dataset.isoHit==='segment'&&h.dataset.isoHitId===g.dataset.segId){result.push({id:g.dataset.segId,x:pt.x,y:pt.y});break;}}
  if(onlyId||result.length>=15)break;
 }return result;
},onlyId);
const candidates=await visible(pages.candidate);
const baseline=results.baseline?new Map((await visible(pages.baseline)).map(x=>[x.id,x])):null;
const ids=candidates.filter(x=>!baseline||baseline.has(x.id)).slice(0,3);assert.equal(ids.length,3);
for(const side of sides){
 const page=pages[side];await page.bringToFront();
 results[side].picks=[];
 for(const target of ids){
  const point=(await visible(page,target.id))[0];assert.ok(point,'same target no longer physically hittable: '+target.id);
  await page.evaluate(()=>{window.__sharedPointer=null;document.addEventListener('pointerdown',e=>{const h=e.target.closest?.('[data-iso-hit]');window.__sharedPointer={kind:h?.dataset.isoHit,id:h?.dataset.isoHitId};},{capture:true,once:true});});
  await page.mouse.click(point.x,point.y);assert.deepEqual(await page.evaluate(()=>window.__sharedPointer),{kind:'segment',id:target.id});
  await page.locator('[data-iso-line-properties="'+target.id+'"]').waitFor({timeout:20000});
  const expected=segments.find(x=>x.id===target.id);
  assert.equal(Number(await page.locator('[data-iso-spec-od]').inputValue()),expected.diameter);
  assert.equal(Number(await page.locator('[data-iso-spec-wt]').inputValue()),expected.thickness);
  results[side].picks.push(target.id);
 }
 svg[side]=await page.evaluate(async()=>{const {serializeIsoCanvasSvg}=await import('./js/iso3d/isoSvgDownload.js');return serializeIsoCanvasSvg(document.querySelector('#iso3d-svg'))});
 await writeFile(out+'/'+side+'-selected.svg',svg[side]);
}
if(svg.baseline)assert.equal(svg.baseline,svg.candidate,'complete selected SVG exact');
assert.equal((svg.candidate.match(/data-seg-id="/g)||[]).length,n);
const p=pages.candidate;
// Actual user-facing SVG download, not only the API-level serialization.
if(!await p.locator('[data-iso-action="export-svg"]').count())await p.locator('[data-iso-open="solver"]').click();
const graphicDownload=p.waitForEvent('download',{timeout:60000});
await p.locator('[data-iso-action="export-svg"],[data-iso-export-svg]').first().click();
const graphicFile=out+'/download.svg';await (await graphicDownload).saveAs(graphicFile);
const graphic=await readFile(graphicFile,'utf8');
assert.equal((graphic.match(/data-seg-id="/g)||[]).length,n);
assert.equal((graphic.match(/class="iso-node" data-node-id="/g)||[]).length,n*2);
results.actualSvgDownload=true;
const omitted=await p.evaluate(ids=>{const h=document.querySelector('#iso3d-canvas-host');return ids.find(id=>!h.querySelector('[data-seg-id="'+id+'"]'));},results.candidate.initialVisibleIds);
assert.ok(omitted);
await p.locator('[data-iso-action="fit"]').click();await p.waitForFunction(id=>!!document.querySelector('#iso3d-svg [data-seg-id="'+id+'"]'),omitted,{timeout:60000});
results.reappeared=omitted;
await p.locator('[data-iso-zoom="in"]').click();
await p.locator('[data-iso-toggle-edit-mode]').first().click();
await p.waitForFunction(n=>document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]').length===n,n,{timeout:60000});
results.editFull=true;
await p.locator('[data-iso-toggle-edit-mode]').first().click();
const dl=p.waitForEvent('download');await p.locator('[data-iso-action="save-project"]').first().click();const saved=out+'/saved.json';await (await dl).saveAs(saved);
const output=JSON.parse(await readFile(saved,'utf8'));assert.deepEqual(output.doc.nodes,doc.nodes);assert.deepEqual(output.doc.segments,doc.segments);
assert.deepEqual(errors,[]);results.svgExact=Boolean(svg.baseline);results.fullExport=true;results.modelExact=true;results.errors=errors;console.log('PASS',JSON.stringify(results));
}finally{await writeFile(out+'/results.json',JSON.stringify({results,errors},null,2));await browser.close();}

