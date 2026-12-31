import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
const out=resolve(process.env.ISO_STAGE_EVIDENCE??'iso-plane-drag-evidence');await mkdir(out,{recursive:true});
const site=await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),receipts=[];
async function run(width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const l=s=>p.locator(s).first();
 const save=async tag=>{const q=p.waitForEvent('download');await l('[data-iso-action="save-project"]').click();await(await q).saveAs(out+'/'+width+'-'+tag+'.json');return JSON.parse(await readFile(out+'/'+width+'-'+tag+'.json','utf8'));};
 const point=async id=>l('#iso3d-svg [data-iso-hit="node"][data-iso-hit-id="'+id+'"]').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
 const plane=async type=>{const more=l('[data-iso-hud-more]');if(await more.getAttribute('aria-expanded')!=='true')await more.click();await l('[data-iso-plane="'+type+'"]').click();await l('[data-iso-plane-elev]').fill('0');await l('[data-iso-plane-elev]').press('Tab');if(await more.getAttribute('aria-expanded')==='true')await more.click();await l('[data-iso-action="fit"]').click();await p.waitForTimeout(150);};
 const drag=async(a,b,check)=>{if(width>=768){await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:8});await check();await p.mouse.up();}else{const s=await ctx.newCDPSession(p);await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});for(let i=1;i<=8;i++)await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(b.x-a.x)*i/8,y:a.y+(b.y-a.y)*i/8}]});await check();await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await s.detach();}};
 const route=async check=>{const a=await point('N2'),b=await point('N1');const dy=Math.abs(a.x-b.x)/3;await drag(a,{x:a.x,y:a.y-dy},check);};
 try{
  await p.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});await selectBrowserModule(p,'3D Iso Draw');
  await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();if(await l('[data-iso-toggle-autofit]').getAttribute('aria-pressed')==='true')await l('[data-iso-toggle-autofit]').click();
  await l('[data-iso-route-direction]').selectOption('+X');await l('[data-iso-range-len]').fill('3000');await l('[data-iso-add-leg]').click();
  if(await l('[data-iso-overlay-btn="nts"]').getAttribute('aria-pressed')==='true')await l('[data-iso-overlay-btn="nts"]').click();
  await l('[data-iso-view]').selectOption('ELEV_XZ');await l('[data-iso-route-direction]').selectOption('+Z');
  const before=await save('before');assert.deepEqual(before.doc.nodes.map(n=>[n.x,n.y,n.z]),[[0,0,0],[3000,0,0]]);
  await plane('XY');assert.match(await l('.iso-draft-plane-note').innerText(),/XY/);
  await route(async()=>{await p.waitForFunction(()=>document.querySelector('[data-iso-hud-drag]')?.textContent.includes('normal to the active working plane'));});
  await p.locator('.iso-banner.is-err').filter({hasText:'normal to the active working plane'}).waitFor();const blocked=await save('blocked');assert.deepEqual(blocked.doc.nodes,before.doc.nodes);assert.deepEqual(blocked.doc.segments,before.doc.segments);
  await plane('XZ');assert.match(await l('.iso-draft-plane-note').innerText(),/XZ/);
  await route(async()=>{await p.waitForFunction(()=>document.querySelector('[data-iso-hud-drag]')?.textContent.includes('1000 mm'));await p.screenshot({path:out+'/'+width+'-plane-preview.png'});});
  await p.waitForFunction(()=>document.querySelectorAll('#iso3d-svg .iso-base-pipes > [data-seg-id]').length===2);const after=await save('after');
  assert.deepEqual(after.doc.nodes.map(n=>[n.x,n.y,n.z]),[[0,0,0],[3000,0,0],[3000,0,1000]]);assert.deepEqual(before.doc.segments,after.doc.segments.slice(0,1));assert.deepEqual(errors,[]);
  await p.screenshot({path:out+'/'+width+'-plane-result.png'});receipts.push({width,height,normalAxisBlocked:true,coordinatesExact:true,expectedLengthMm:1000,actualLengthMm:after.doc.nodes[2].z,errors});
 }catch(e){await p.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
try{await run(1440,900);await run(390,844);}finally{await writeFile(out+'/receipt.json',JSON.stringify(receipts,null,2));await browser.close();site.server.close();}
console.log(JSON.stringify(receipts));
