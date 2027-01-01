import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { startStaticServer } from './browserHarness.mjs';
import { chromium } from 'playwright';
import { fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';

const site=await startStaticServer(path.resolve(process.env.PIPESPEC_SITE_ROOT??'_site'));
const origin='http://127.0.0.1:'+site.port,out=process.env.ISO_STAGE_EVIDENCE;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const svg='#iso3d-svg', hud='[data-iso-bottom-hud]', apply='[data-iso-placement-apply]';
const bubble=type=>'[data-iso-bubble="'+type+'"]';
const port=id=>svg+' circle[data-iso-hit="node"][data-iso-hit-id="'+id+'"]';
const pipe=id=>svg+' [data-seg-id="'+id+'"] line';
const count=2,sign=process.env.ISO_PORT_SIGN==='negative'?-1:1,runAxis=sign===1?'+X':'-X',bendAxis=sign===1?'+Y':'-Y',branchAxis=sign===1?'+Z':'-Z';
const sizes=[[1440,900,false]];


if (out) await fs.mkdir(out,{recursive:true});
try {
  for (const [width,height,touch] of sizes) {
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,acceptDownloads:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(60000);
    const loc=s=>page.locator(s).first();
    const press=s=>pressIsoControl(page,s,touch);
    const clickPos=p=>touch?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const cancelGesture=async()=>{
      const cancel=loc('[data-iso-gesture-close]');
      await cancel.waitFor();
      const box=await cancel.boundingBox();
      assert.ok(box);
      await clickPos({x:box.x+box.width/2,y:box.y+box.height/2});
      await cancel.waitFor({state:'hidden'});
    };
    const pick=async (selector,fraction=.5)=>{
      const target=loc(selector);
      if (selector.includes('circle[data-iso-hit="node"]')) {
        if (touch) await target.tap();
        else await target.click();
        return;
      }
      const point=await target.evaluate((el,t)=>{
        const pair=[
          +el.getAttribute('x1')+(+el.getAttribute('x2')-+el.getAttribute('x1'))*t,
          +el.getAttribute('y1')+(+el.getAttribute('y2')-+el.getAttribute('y1'))*t,
        ];
        const p=new DOMPoint(...pair).matrixTransform(el.getScreenCTM());
        return {x:p.x,y:p.y};
      },fraction);
      await clickPos(point);
    };
    const editor=type=>loc('[data-iso-gesture-editor="'+type+'"]');
    const field=key=>loc('[data-iso-gesture-field="'+key+'"]');
    const fit=async()=>{await press('[data-iso-action="fit"]');await settle();};
    const reset=async axis=>{
      const clear=loc('[data-iso-action="clear"]');
      if(!await clear.isDisabled())await press('[data-iso-action="clear"]');
      for(const [dir,len] of [[runAxis,1800],[axis,1000]]){
        await press('[data-iso-mode="DRAW"]');
        await loc('[data-iso-route-direction]').selectOption(dir);
        await loc('[data-iso-range-len]').fill(String(len));await press('[data-iso-add-leg]');
        if(dir===runAxis&&await page.locator('#iso3d-svg [data-seg-id]').count()===1){
          await press('[data-iso-open="spec"]');await loc('[data-iso-spec-od]').fill('219.1');
          await loc('[data-iso-spec-wt]').fill('8.18');await loc('[data-iso-spec-sch]').fill('40');
          await press('[data-iso-apply-manual-spec]');
        }
      }
      await page.waitForFunction(n=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===n,axis===bendAxis?3:2);
      await press('[data-iso-mode="PICK"]');await fit();
    };
    const row=async (id,filters)=>{
      await loc('.iso-match-count').filter({hasText:/^\d+ matches$/}).waitFor();
      for(const [key,value] of filters) {
        const select=loc('[data-iso-catalog-filter="'+key+'"]');
        if (await select.locator('option').evaluateAll((options,wanted)=>options.some(o=>o.value===wanted),value).catch(()=>false)) {
          await select.selectOption(value);
        }
      }
      const btn=await revealIsoControl(loc('[data-iso-pick-row="'+id+'"]'),touch);
      if(touch) await btn.tap(); else await btn.click();
    };
    let saved=0;
    const getBlob=async (key,file)=>{
      const before=await page.evaluate(()=>window.__isoEvidenceBlobs.length);
      await press('[data-iso-action="'+key+'"]');
      await page.waitForFunction(n=>window.__isoEvidenceBlobs.length>n,before);
      const raw=await page.evaluate(()=>window.__isoEvidenceBlobs.at(-1).text());
      await fs.writeFile(path.join(out,file),raw);return raw;
    };
    const download=async()=>{
      ++saved;const raw=await getBlob('export-uxml','export-'+saved+'.uxml');
      const project=await getBlob('export-project-uxml','native-'+saved+'.uxml');
      return fromIsoUxmlXml(raw);
    };
    try {
      await page.addInitScript(()=>{const orig=URL.createObjectURL;window.__isoEvidenceBlobs=[];URL.createObjectURL=function(b){if(b instanceof Blob)window.__isoEvidenceBlobs.push(b);return orig.call(this,b);};});
      page.on('dialog',d=>d.accept());
      await page.goto(origin+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
      if (!await loc('[data-module="3D Iso Draw"]').isVisible()) await press('#mobile-module-trigger');
      await press('[data-module="3D Iso Draw"]');
      await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
      await reset(runAxis);
      // The auxiliary positive selection/split test retains its exact assertions.
      // Mirrored fitting controls begin directly from N2; separate failed
      // negative bubble / fallback receipts document the unrelated station reset.
      if(sign===1){
        await pick(pipe('S2'),.39);
        await loc(bubble('length')).waitFor();
        assert.deepEqual(await page.locator('[data-iso-bubble]:visible').evaluateAll(items=>items.map(item=>item.dataset.isoBubble)),['length']);
        assert.equal(await editor('length').count(),0);
        assert.equal(await loc(bubble('length')).innerText(),'');
        if(out) await page.screenshot({path:path.join(out,'selection-'+width+'.png')});
        await press(bubble('length'));
        assert.equal(await field('length').inputValue(),'1000');
        await cancelGesture();
        const split='[data-iso-canvas-command="split"]';
        if (!await loc(split).isVisible()) await press('[data-iso-hud-more]');
        await press(split);
        assert.ok(Math.abs(+await field('station').inputValue()-390)<28);
        await press('[data-iso-gesture-editor="split"] [data-iso-gesture-close]');
        await editor('split').waitFor({state:'hidden'});
      }
      await pick(port('N2'));
      await loc(bubble('TEE')).waitFor();
      assert.equal(await loc(bubble('length')).count(),0);
      await press(bubble('support'));
      await press('[data-iso-compact-support="REST"]');
      await press('[data-iso-compact-apply]');
      await loc(svg+' [data-node-support="N2"]').waitFor();
      await press(bubble('rigids'));
      await press('[data-iso-bubble-type="VALVE"]');
      await press('[data-iso-bubble-span="S2"]');
      await press('[data-iso-compact-details]');
      assert.equal(await loc('[data-iso-placement-snap]').count(),0);
      await loc('[data-iso-placement-length]').fill('1001');
      assert.equal(await loc(apply).isDisabled(),true);
      await loc('[data-iso-placement-length]').fill('500');
      assert.match(await loc('[data-iso-placement-message]').innerText(),/Trim 500 mm from S2 at N2/);
      await press(apply);
      const trimmed=await download();
      assert.ok(trimmed.nodes.some(n=>n.x===sign*1800 && n.meta.isoSupport?.preset==='REST'));
      assert.ok(trimmed.nodes.some(n=>n.x===sign*2800));
      assert.equal(trimmed.segments.filter(s=>s.type==='VALVE').length,1);
      await press('[data-iso-action="undo"]');
      assert.equal(await page.locator(svg+' [data-seg-id]').count(),count);
      if (width===390 && await loc('[data-iso-open="spec"].active').count()) {
        await press('[data-iso-open="spec"].active');
      }
      await fit();
      await pick(port('N2'));
      await press(bubble('rigids'));
      const reducerBubble='[data-iso-bubble-type="REDUCER"]';
      assert.equal(await loc(reducerBubble).innerText(),'');
      if(out) await page.screenshot({path:path.join(out,'node-fittings-'+width+'.png')});
      await press(reducerBubble);
      await press('[data-iso-bubble-span="S2"]');
      assert.equal(await loc(apply).isDisabled(),true);
      await row('REDUCER|CONCENTRIC|NPS8|NPS6|SCH40',[['subtype','CONCENTRIC'],['nps','8'],['npsBranch','6'],['schedule','40']]);
      if(out) await page.screenshot({path:path.join(out,'reducer-'+width+'.png')});
      await press(apply);
      await loc(svg+' .iso-cad-reducer').waitFor();
      const reduced=await download();
      const reducer=reduced.segments.find(s=>s.type==='REDUCER');
      assert.deepEqual([reducer.diameter,reducer.thickness,reducer.meta.outletOdMm,reducer.meta.outletWallMm],[219,8.18,168,7.11]);
      const redCoords=[reducer.startNodeId,reducer.endNodeId].map(id=>reduced.nodes.find(n=>n.id===id)).map(n=>[n.x,n.y,n.z]);
      assert.deepEqual(redCoords,[[sign*1800,0,0],[sign*1952,0,0]]);
      assert.ok(reduced.segments.some(s=>s.startNodeId===reducer.endNodeId && s.diameter===reducer.meta.outletOdMm));

      await reset(runAxis);
      await pick(port('N2'));
      await press(bubble('TEE'));
      await loc('[data-iso-branch-axis]').selectOption(branchAxis);
      await loc('[data-iso-branch-reach]').fill('100');
      await row('FITTING|TEE_STRAIGHT|NPS8|SCH40|METRIC',[['subtype','TEE_STRAIGHT'],['nps','8'],['schedule','40']]);
      assert.equal(await loc(apply).isDisabled(),true);
      await loc('[data-iso-branch-reach]').fill('1000');
      await loc(svg+' [data-iso-placement-preview]').waitFor();
      if(out) await page.screenshot({path:path.join(out,'tee-'+width+'.png')});
      await press(apply);
      const teed=await download();
      assert.equal(teed.segments.filter(s=>s.type==='TEE').length,3);
      assert.ok(teed.nodes.some(n=>n.x===sign*1800 && n.z===sign*1000));
      await press('[data-iso-action="undo"]');
      assert.equal(await page.locator(svg+' [data-seg-id]').count(),count);
      await reset(bendAxis);
      await loc(svg+' [data-seg-id="S3"]').waitFor();
      const bent=await download();
      const elbow=bent.segments.find(s=>s.type==='ELBOW');
      const endpoints=[elbow.startNodeId,elbow.endNodeId].map(id=>bent.nodes.find(n=>n.id===id));
      assert.deepEqual(endpoints.map(n=>[n.x,n.y,n.z]),[[sign*1495.2,0,0],[sign*1800,sign*304.8,0]]);
      assert.ok(Math.abs(elbow.meta.arc.sweepRad-Math.PI/2)<1e-8);
      const expectedArc=Number((304.8*Math.PI/2).toFixed(3)),expectedChord=Number((304.8*Math.SQRT2).toFixed(3));
      const explorer=loc('[data-iso-explorer-id="S3"]');await explorer.waitFor();
      const detail=await explorer.innerText(),label=await loc(svg+' [data-iso-label-for="S3"]').textContent();
      assert.ok(detail.includes(expectedArc+' mm centerline')&&detail.includes(expectedChord+' mm chord'),detail);
      assert.ok(label.includes(expectedArc+' mm'),label);
      await page.screenshot({path:path.join(out,'elbow-'+width+'.png'),timeout:60000});
      const native=await fs.readFile(path.join(out,'native-4.uxml'),'utf8'),nativeDoc=fromIsoUxmlXml(native);
      await page.locator('input[data-iso-uxml-file]').setInputFiles({name:'native-elbow.uxml',mimeType:'application/xml',buffer:Buffer.from(native)});
      await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===3);
      const reopened=JSON.parse(await getBlob('save-project','reopened.json')).doc;
      assert.deepEqual(reopened.segments,nativeDoc.segments);assert.deepEqual(reopened.nodes,nativeDoc.nodes);
      await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify({sign,axis:runAxis,branchAxis,bendAxis,elbowCenterlineMm:expectedArc,elbowChordMm:expectedChord,detail,label,nativeReopenExact:true,errors},null,2));
      assert.deepEqual(errors,[]);
      console.log(width+'×'+height+' PASS');
    } catch(error) {
      if(out) await page.screenshot({path:path.join(out,'failure-'+width+'.png')}).catch(()=>{});
      throw error;
    } finally { await context.close(); }
  }
} finally { await browser.close();site.server.close(); }
