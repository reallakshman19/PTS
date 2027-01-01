/** An observed, non-qualification performance benchmark: same geometry and true user pointer actions. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';import {matchIsoProjection} from './iso-paired-viewport-ready.mjs';
const n=Number(process.env.ISO_SCALE_N??1000),out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-scale-evidence');await mkdir(out,{recursive:true});
assert.ok([1000,10000,50000].includes(n));const cols=Math.ceil(Math.sqrt(n*1.5)),nodes=[],segments=[];
for(let i=0;i<n;i++){
 const a='N'+(2*i+1),b='N'+(2*i+2),x=(i%cols)*1600,y=Math.floor(i/cols)*2200;
 nodes.push({id:a,x,y,z:0,meta:{}},{id:b,x:x+1100,y:y,z:0,meta:{}});
 segments.push({id:'S'+(i+1),startNodeId:a,endNodeId:b,type:'PIPE',diameter:114.3,thickness:6,material:'Carbon Steel',meta:{}});
}
const doc={schema:'pipetools-iso3d-sketch/v1',unit:'mm',nextNodeSeq:2*n+1,nextSegSeq:n+1,nodes,segments,activeNodeId:'N1',selectedNodeId:null,selectedSegmentId:null,activeDefaults:{diameter:null,thickness:null,schedule:null,catalogRowId:null,material:null,process:{}},history:{past:[],future:[]}};
const file=out+'/fixture.json';await writeFile(file,JSON.stringify({schema:'pipetools-iso3d-project/v1',doc,drawingUpAxis:'Z',solverMode:'AUTO'}));
const result={n,fixture:'synthetic nonconnected straight spans',status:'IN_PROGRESS',sides:{}},record=()=>writeFile(out+'/receipt.json',JSON.stringify(result,null,2));await record();
const reference={width:1074,height:594};
const pct=(v,p)=>v.length?[...v].sort((a,b)=>a-b)[Math.ceil(v.length*p)-1]:null;
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
let sameIds=null;
async function bench(side,root){
 const r=result.sides[side]={stage:'opening',errors:[],zooms:[],picks:[]};await record();const server=await startStaticServer(resolve(root));const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});p.on('pageerror',e=>r.errors.push(e.message));
 const l=s=>p.locator(s).first();const read=()=>p.evaluate(()=>{const h=document.querySelector('#iso3d-canvas-host');return {view:h._isoProj.view,projected:h._isoProj.segProj.length,nodes:h._isoProj.nodeProj.size,rendered:h.querySelectorAll('.iso-base-pipes > [data-seg-id]').length};});
 const actualTargets=(ids=null)=>p.evaluate(ids=>{
  const found=[];for(const g of document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]')){
   const id=g.dataset.segId;if(ids&&!ids.includes(id))continue;const el=g.querySelector('line');if(!el?.getTotalLength)continue;
   for(const f of [.5,.35,.65,.2,.8]){const pt=el.getPointAtLength(el.getTotalLength()*f).matrixTransform(el.getScreenCTM());const h=document.elementFromPoint(pt.x,pt.y)?.closest('[data-iso-hit]');if(h?.dataset.isoHit==='segment'&&h.dataset.isoHitId===id){found.push({id,x:pt.x,y:pt.y});break;}}
   if(!ids&&found.length>=20)break;
  }return found;
 },ids);
 try{
  if(process.env.ISO_SCALE_PROFILE==='1')await p.addInitScript(()=>{
   const set=Storage.prototype.setItem,stringify=JSON.stringify;
   window.__isoStorageProfile=[];
   Storage.prototype.setItem=function(key,value){const t=performance.now();let ok=false;try{const result=set.call(this,key,value);ok=true;return result;}finally{if(key==='pipetools.session.v1')window.__isoStorageProfile.push({kind:'storage',ms:performance.now()-t,chars:String(value).length,ok});}};
   JSON.stringify=function(value,...args){if(!value?.engineering?.iso3d)return stringify.call(this,value,...args);const t=performance.now();const text=stringify.call(this,value,...args);window.__isoStorageProfile.push({kind:'stringify',ms:performance.now()-t,chars:text.length});return text;};
  });
  const cold=Date.now();await p.goto('http://127.0.0.1:'+server.port+'/pipetools/',{waitUntil:'domcontentloaded',timeout:60000});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');await l('#iso3d-svg').waitFor();await matchIsoProjection(p,reference);r.coldReadyMs=Date.now()-cold;r.stage='import';await record();
  const importTime=Date.now(),q=p.waitForEvent('filechooser');await l('[data-iso-action="import-uxml"]').click();await(await q).setFiles(file);
  await p.waitForFunction(n=>document.querySelector('#iso3d-canvas-host')._isoProj?.segProj.length===n,n,{timeout:180000});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));r.importMs=Date.now()-importTime;r.initial=await read();r.stage='zoom';await record();
  for(let i=0;i<7;i++){
   const start=Date.now();await l('[data-iso-zoom="in"]').click({timeout:60000});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));r.zooms.push({...await read(),ms:Date.now()-start});await record();
  }
  r.stage='picks';await record();
  const cdp=process.env.ISO_SCALE_CPU_PROFILE==='1'?await p.context().newCDPSession(p):null;
  if(cdp){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:500});await cdp.send('Profiler.start');}
  const targets=await actualTargets(sameIds),ids=sameIds??targets.map(t=>t.id);if(!sameIds)sameIds=ids;
  assert.ok(ids.length>=5,'not enough actual physically hittable targets');
  for(const id of ids){
   const target=(await actualTargets([id]))[0];if(!target){r.picks.push({id,status:'NOT_HITTABLE'});continue;}
   await p.evaluate(id=>{window.__isoScalePick=null;if(window.__isoStorageProfile)window.__isoStorageProfile.length=0;document.addEventListener('pointerdown',e=>{
    const h=e.target.closest?.('[data-iso-hit]');const t=performance.now(),actual=h?.dataset.isoHitId;
    const check=()=>{const g=document.querySelector('#iso3d-svg [data-seg-id="'+CSS.escape(id)+'"].is-selected'),field=document.querySelector('[data-iso-line-properties="'+CSS.escape(id)+'"]');
     if(g&&field){window.__isoScalePick={id,actual,ms:performance.now()-t};}else if(performance.now()-t<20000)requestAnimationFrame(check);};
    requestAnimationFrame(check);
   },{capture:true,once:true});},id);
   await p.mouse.click(target.x,target.y);await p.waitForFunction(()=>window.__isoScalePick,null,{timeout:25000});const picked=await p.evaluate(()=>window.__isoScalePick);
   assert.equal(picked.actual,id);assert.equal(Number(await l('[data-iso-spec-od]').inputValue()),114.3);assert.equal(Number(await l('[data-iso-spec-wt]').inputValue()),6);const profile=process.env.ISO_SCALE_PROFILE==='1'?await p.evaluate(()=>({events:window.__isoStorageProfile,fastSelection:document.querySelector('#iso3d-canvas-host')._isoLastFastSelection})):null;
   r.picks.push({...picked,status:'PASS',...(profile?{profile}:{})});await record();
  }
  if(cdp){const {profile}=await cdp.send('Profiler.stop');await writeFile(out+'/'+side+'-cpu-profile.json',JSON.stringify(profile));await cdp.detach();}
  const vals=r.picks.filter(x=>x.status==='PASS').map(x=>x.ms);r.pickP50Ms=pct(vals,.5);r.pickP95Ms=pct(vals,.95);r.pickCount=vals.length;
  r.stage='save';await record();const qsave=p.waitForEvent('download',{timeout:120000});await l('[data-iso-action="save-project"]').click({timeout:60000});const d=out+'/'+side+'-saved.json';await(await qsave).saveAs(d);const saved=JSON.parse(await readFile(d,'utf8'));assert.deepEqual(saved.doc.nodes,nodes);assert.deepEqual(saved.doc.segments,segments);r.modelExact=true;
  r.stage='svg';await record();const qs=p.waitForEvent('download',{timeout:120000});const exportBtn=l('[data-iso-action="export-svg"]');if(!await exportBtn.count())await l('[data-iso-open="solver"]').click();await l('[data-iso-action="export-svg"],[data-iso-export-svg]').click({timeout:60000});const path=out+'/'+side+'-complete.svg';await(await qs).saveAs(path);const xml=await readFile(path,'utf8');r.svgMembers=(xml.match(/data-seg-id="/g)||[]).length;r.svgNodes=(xml.match(/class="iso-node" data-node-id="/g)||[]).length;assert.equal(r.svgMembers,n);assert.equal(r.svgNodes,n*2);
  assert.deepEqual(r.errors,[]);r.stage='DONE';await record();
 }catch(e){r.stage='FAILED: '+r.stage;r.error=String(e).slice(0,1200);await record();}finally{await p.close();server.server.close();}
}
try{await bench('candidate',process.env.PIPESPEC_SITE_ROOT??'_site');if(process.env.ISO_SCALE_BASELINE_ROOT)await bench('baseline',process.env.ISO_SCALE_BASELINE_ROOT);result.status=Object.values(result.sides).every(x=>x.stage==='DONE')?'DONE':'INCOMPLETE';await record();}finally{await browser.close();}
console.log(JSON.stringify({n,status:result.status,sides:Object.fromEntries(Object.entries(result.sides).map(([k,v])=>[k,{stage:v.stage,importMs:v.importMs,initial:v.initial,zoom:v.zooms.at(-1),pickCount:v.pickCount,p50:v.pickP50Ms,p95:v.pickP95Ms,svgMembers:v.svgMembers,modelExact:v.modelExact,error:v.error}]))}));

if(result.status!=='DONE')process.exitCode=1;
