/** Owner review probe: actual packaged browser, no model injection or mocked PDF renderer. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startStaticServer, selectBrowserModule } from './browserHarness.mjs';

const out = resolve(process.env.ISO_STAGE_EVIDENCE ?? 'iso-review-pdf-ui');
await mkdir(out,{recursive:true});
const site = await startStaticServer(resolve(process.env.PIPESPEC_SITE_ROOT ?? '_site'));
const browser = await chromium.launch({args:['--no-sandbox']});
const results = {browser:browser.version(),cases:[]};
const write=()=>writeFile(out+'/receipt.json',JSON.stringify(results,null,2));
async function exercise(width,height) {
  const ctx = await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true});
  const page = await ctx.newPage(), r={width,height,requests:[],errors:[],console:[],status:'IN_PROGRESS'};
  results.cases.push(r);await write();
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>r.errors.push(e.message));
  page.on('requestfailed',req=>r.requests.push({url:req.url(),error:req.failure()?.errorText}));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))r.console.push(m.text());});
  const l=s=>page.locator(s).first();
  const openFileAction=async key=>{
    const button=l('[data-iso-action="'+key+'"]');
    if(!await button.isVisible() && await l('[data-iso-file-menu] summary').count())await l('[data-iso-file-menu] summary').click();
    await button.click();
  };
  try{
    await page.goto('http://127.0.0.1:'+site.port+'/pipetools/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,null,{timeout:60000});
    await selectBrowserModule(page,'3D Iso Draw');await l('#iso3d-svg').waitFor();
    await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();
    await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption('+X');
    await l('[data-iso-range-len]').fill('2000');await l('[data-iso-add-leg]').click();
    await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('114.3');
    await l('[data-iso-spec-wt]').fill('6');await l('[data-iso-apply-manual-spec]').click();
    await l('[data-iso-action="fit"]').click();
    r.layout=await page.evaluate(()=>{
      const rect=el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};};
      const host=document.querySelector('#iso3d-canvas-host'), bar=document.querySelector('[data-iso-strip]');
      const controls=[...bar.querySelectorAll('button,summary')].filter(el=>el.getClientRects().length).map(el=>{
        const b=el.getBoundingClientRect(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        const fragments=[];let node;
        while(node=walker.nextNode()){
          if(!node.textContent.trim()||!node.parentElement.getClientRects().length)continue;
          const range=document.createRange();range.selectNodeContents(node);
          for(const f of range.getClientRects())if(f.width&&f.height)fragments.push({text:node.textContent.trim(),left:f.left,right:f.right,top:f.top,bottom:f.bottom});
        }
        return {text:el.innerText,aria:el.getAttribute('aria-label'),...rect(el),fragments,
          clipped:fragments.some(f=>f.left<b.left-1||f.right>b.right+1||f.top<b.top-1||f.bottom>b.bottom+1)};
      });
      return {devicePixelRatio,canvas:rect(host),toolbar:rect(bar),client:{w:innerWidth,h:innerHeight},overflow:document.documentElement.scrollWidth>innerWidth,controls};
    });
    await page.screenshot({path:out+'/'+width+'-before.png'});
    let download=page.waitForEvent('download');await openFileAction('save-project');await (await download).saveAs(out+'/'+width+'-project.json');
    const {doc}=JSON.parse(await readFile(out+'/'+width+'-project.json','utf8'));
    assert.deepEqual(doc.nodes.map(n=>[n.x,n.y,n.z]),[[0,0,0],[2000,0,0]]);
    assert.equal(doc.segments[0].diameter,114.3);assert.equal(doc.segments[0].thickness,6);
    r.geometryExact=true;
    if(width===1366){
      await openFileAction('export-pdf');await l('.iso-pdf-settings').waitFor();
      await page.screenshot({path:out+'/pdf-settings.png'});
      const pending=page.waitForEvent('download',{timeout:180000}).then(d=>({d}),e=>({error:String(e)}));
      await l('[data-iso-pdf-submit]').click();
      const status=await Promise.race([
        pending,
        page.locator('[data-iso-pdf-status="ERROR"]').waitFor({timeout:180000}).then(async()=>({error:await page.locator('[data-iso-pdf-status="ERROR"]').innerText()}),()=>({error:'PDF status deadline'}))
      ]);
      if(status.d){
        const file=out+'/isometric.pdf';await status.d.saveAs(file);const bytes=await readFile(file);
        assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
        r.pdf={status:'DOWNLOADED',bytes:bytes.length,notice:await l('[data-iso-pdf-status]').innerText()};
      }else r.pdf={status:'FAIL',error:status.error};
      await page.screenshot({path:out+'/pdf-outcome.png'});
    }
    r.status='DONE';
  }catch(err){r.status='FAIL';r.failure=String(err);await page.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});}
  finally{await write();await ctx.close();}
}
try{for(const [w,h] of [[1440,900],[1366,768],[1024,768],[390,844]])await exercise(w,h);}
finally{await browser.close();site.server.close();await write();}
console.log(JSON.stringify(results.cases.map(({width,layout,status,pdf,failure})=>({width,status,pdf,failure,clipped:layout?.controls.filter(x=>x.clipped).map(x=>x.text)}))));
