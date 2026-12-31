import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule,selectAnalysisTool} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const dir=process.env.ANALYSIS_SCREENSHOT_DIR??'analysis-screenshots';await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(process.env.ANALYSIS_SITE_ROOT);
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{})});
const records=[];
try{
 for(const viewport of [{width:1440,height:900},{width:1280,height:800},{width:390,height:844}]){
  const p=await browser.newPage({viewport,hasTouch:viewport.width<500});const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype; const trace=new WeakMap(),frame=new WeakMap();
   for(const method of ['beginPath','moveTo','lineTo','fillRect','stroke']){
    const fn=proto[method];
    proto[method]=function(...args){
     if(this.canvas.id==='canvas-simp-3d'){
      if(method==='fillRect'&&args[0]===0&&args[1]===0&&args[2]===this.canvas.width&&args[3]===this.canvas.height)frame.set(this.canvas,[]);
      if(method==='beginPath')trace.set(this,[]);
      if(method==='moveTo'||method==='lineTo'){const t=this.getTransform(),q=t.transformPoint(new DOMPoint(args[0],args[1]));trace.get(this)?.push([q.x,q.y]);}
      if(method==='stroke'){const path=trace.get(this),t=this.getTransform();if(path?.length===2){const w=this.lineWidth*Math.hypot(t.a,t.b);if(Math.abs(w-3)<1e-8||Math.abs(w-6)<1e-8)frame.get(this.canvas)?.push({path,width:w});}}
     }
     return fn.apply(this,args);
    }
   }
   window.readLegStrokeFrame=()=>frame.get(document.querySelector('#canvas-simp-3d'));
  });
  await p.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1',{waitUntil:'domcontentloaded'});
  await selectBrowserModule(p,'2D Bundle Calc');await selectAnalysisTool(p,'simp');
  const tabs=p.getByRole('tablist',{name:'Route legs'}).getByRole('tab');
  const canvas=p.locator('#canvas-simp-3d[data-bundle-drawing-state="ready"]');
  await canvas.waitFor();await p.waitForFunction(()=>window.readLegStrokeFrame()?.length===3);
  const legId=await tabs.nth(1).getAttribute('data-simp-leg-tab');
  await tabs.nth(1).click();
  await p.waitForFunction(id=>document.querySelector('[data-simp-leg-tab][aria-selected="true"]')?.dataset.simpLegTab===id&&document.querySelector('#canvas-simp-3d[data-bundle-drawing-state="ready"]')?.dataset.simpleActiveLeg===id&&window.readLegStrokeFrame()?.[1]?.width===6,legId);
  const read=async()=>p.evaluate(()=>({strokes:window.readLegStrokeFrame(),state:document.querySelector('#canvas-simp-3d').dataset.bundleDrawingState}));
  const before=await read();
  const lens=[3.048,6.096,1.524],dirs=[[Math.sqrt(3)/2,.5],[0,-1],[-Math.sqrt(3)/2,.5]];
  function verify(data,lengths){
   assert.equal(data.state,'ready');assert.equal(data.strokes.length,3);
   const vectors=data.strokes.map(s=>s.path[1].map((v,i)=>v-s.path[0][i]));
   const scale=Math.hypot(...vectors[0])/lengths[0];let maxError=0;
   for(let i=0;i<3;i++){for(let j=0;j<2;j++){maxError=Math.max(maxError,Math.abs(vectors[i][j]/scale-dirs[i][j]*lengths[i]));if(i)assert.ok(Math.abs(data.strokes[i].path[0][j]-data.strokes[i-1].path[1][j])<1e-6,'physical endpoints connected');}}
   const endpoint=data.strokes[2].path[1].map((x,j)=>(x-data.strokes[0].path[0][j])/scale);
   const expected=dirs.reduce((s,d,i)=>s.map((v,j)=>v+d[j]*lengths[i]),[0,0]);
   assert.ok(maxError<1e-6);assert.ok(endpoint.every((x,j)=>Math.abs(x-expected[j])<1e-6));
   return {maxProjectedErrorM:maxError,actualEndpointProjectedM:endpoint,expectedEndpointProjectedM:expected,activeLegRatio:Math.hypot(...vectors[1])/Math.hypot(...vectors[0]),expectedRatio:lengths[1]/lengths[0]};
  }
  const a=verify(before,lens);
  const length=p.locator('[data-simp-seg-id]:not([hidden]) [data-simp-seg-field="len"]');assert.equal(await length.inputValue(),'6.096');
  await length.scrollIntoViewIfNeeded();await length.fill('8.096');
  await p.waitForFunction(()=>{const s=window.readLegStrokeFrame();return document.querySelector('#canvas-simp-3d')?.dataset.bundleDrawingState==='ready'&&s?.length===3&&Math.abs(Math.hypot(...s[1].path[1].map((x,j)=>x-s[1].path[0][j]))/Math.hypot(...s[0].path[1].map((x,j)=>x-s[0].path[0][j]))-8.096/3.048)<1e-6;});
  const after=await read(),b=verify(after,[3.048,8.096,1.524]);assert.equal(await length.evaluate(e=>document.activeElement===e),true);
  const visibility=await p.evaluate(()=>{const c=document.querySelector('#canvas-simp-3d').getBoundingClientRect(),f=document.activeElement.getBoundingClientRect(),v=visualViewport;return {canvas:[c.top,c.bottom],field:[f.top,f.bottom],height:v.height,offsetTop:v.offsetTop,keyboard:'not native; emulation only'};});
  assert.deepEqual(errors,[]);records.push({viewport,before:a,after:b,strokesBefore:before,strokesAfter:after,visibility,errors});
  await p.screenshot({path:dir+'/geometry-'+viewport.width+'.png'});await p.close();
 }
 await writeFile(dir+'/witness.json',JSON.stringify(records,null,2));console.log(JSON.stringify(records.map(({viewport,before,after,visibility})=>({viewport,before,after,visibility})),null,2));
}finally{await browser.close();await new Promise(r=>server.close(r));}
