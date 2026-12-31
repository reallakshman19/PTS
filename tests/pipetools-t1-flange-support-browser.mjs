import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,findBrowserExecutable} from './browserHarness.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.env.T1_FLANGE_EVIDENCE??path.resolve('.t1-flange-browser');await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.PIPESPEC_SITE_ROOT?path.resolve(process.env.PIPESPEC_SITE_ROOT):undefined);
const local=process.env.PIPETOOLS_BROWSER_PATH?findBrowserExecutable():undefined;
const browser=await chromium.launch({headless:true,...(local?{executablePath:local,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1440,height:900}}),receipts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
const sourceRows=JSON.parse(await readFile(new URL('../data/normalized/flanges-so-expanded.json',import.meta.url),'utf8')).rows;
async function query(q,id){
 await page.locator('#global-search').fill(q);await page.locator('#global-search').press('Enter');
 await page.waitForFunction(q=>document.querySelector('.search-query-pill')?.textContent.includes('"'+q+'"'),q);
 if(id)await page.waitForFunction(id=>document.querySelector('#table-frame tr.selected')?.dataset.rowId===id,id);
 return page.locator('.search-query-pill').innerText();
}
async function inspector(){if(!(await page.locator('#inspector-panel').isVisible()))await page.getByRole('button',{name:'Inspector',exact:true}).click();}
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
 for(const [n,cl] of [['2',150],['4',300],['6',400],['12',600],['8',900],['2',1500]]){
  const id='FLANGE|SO|NPS'+n+'|CL'+cl+'|METRIC',r=sourceRows.find(x=>x.id===id);assert.ok(r);
  const pill=await query('FLANGE '+n+'" CL'+cl+' RF SO',id);assert.match(pill,/1 match$/);
  await page.waitForFunction(()=>document.querySelector('#source-svg-kicker')?.textContent.includes('Flan2')||document.querySelector('[data-dxf-symbol-svg]')?.getAttribute('data-symbol-code')==='Flan2');
  await inspector();
  for(const field of ['flangeOdMm','flangeThicknessMm','pcdMm','soBoreMm','weightKg','boltCount']){
   const fact=page.locator('#inspector-panel [data-fact-path="'+field+'"]').first();
   await fact.waitFor();const raw=await fact.innerText();assert.ok(raw.includes(String(r[field])),field+' '+raw);
  }
  receipts.push({id,pill,od:r.flangeOdMm,bore:r.soBoreMm,weight:r.weightKg,boltCount:r.boltCount});
  await page.locator('#inspector-panel [data-fact-path="soBoreMm"]').first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'SO-'+cl+'.png')});
  await page.locator('[data-inspector-close]').click();
 }
 for(const q of ['FLANGE 2" CL2500 RF SO','FLANGE 24" CL1500 RF SO','FLANGE 2" CL150 RTJ SO','BOLTSET','BOLT SET DN50 CL150','FLANGE BOLTSETS CL300']){
  const pill=await query(q);assert.match(pill,/0 (matches|review candidates)/);assert.equal(await page.locator('#table-frame tr[data-row-id]').count(),0);
  if(q.includes('BOLT'))await page.getByText(/Standalone boltset catalogue unavailable/).waitFor();
  receipts.push({q,pill});
 }
 await page.locator('[data-browse-flange-bolting]').click();await page.waitForFunction(()=>document.querySelector('#dashboard-zone [data-card="FLANGE"]')?.classList.contains('active')&&!document.querySelector('[data-search-strip]')&&document.querySelector('#table-frame tr[data-row-id]'));
 receipts.push({boltset:'explicit no-match and browse flange action'});
 // Desktop shelf, then clear a specific support search without leaving family.
 await page.locator('#dashboard-zone [data-card="SUPPORT"]').click();await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length===2);
 assert.match(await page.locator('#dashboard-zone').innerText(),/project-default support records only/);
 await query('PIPE SHOE','SUPPORT|SHOE');await inspector();assert.match(await page.locator('#inspector-panel').innerText(),/PROJECT_DEFAULT only/);
 assert.equal(await page.locator('#inspector-panel [data-handoff-target]').count(),0);
 await page.screenshot({path:path.join(out,'support-shoe.png')});await page.locator('[data-inspector-close]').click();
 await page.locator('[data-clear-search]').click();await page.waitForFunction(()=>!document.querySelector('[data-search-strip]')&&document.querySelector('#dashboard-zone [data-card="SUPPORT"]')?.classList.contains('active'));
 await page.locator('#dashboard-zone [data-group="subtype"][data-card=""]').click();await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length===2);
 await page.locator('#db-health-chip summary').click();const health=page.locator('#db-health-chip [data-card="SUPPORT"]');assert.equal(await health.isEnabled(),true);await health.click();receipts.push({support:'desktop shelf, exact search, clear and health entry',count:2});
 // Finish the desktop health action and the breakpoint render before using the live mobile selector.
 await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id^="SUPPORT|"]').length===2);
 await page.setViewportSize({width:390,height:850});
 const mobile=page.locator('[data-mobile-component-select]');
 await mobile.waitFor({state:'visible'});
 // Family changes load asynchronously and replace the selector. A select's immediate native value
 // is not evidence that the new family has loaded; confirm real, selected catalogue rows each time.
 for(const family of ['PIPE','SUPPORT']){
  const previous=await mobile.elementHandle();
  await mobile.selectOption(family);
  await page.waitForFunction(el=>!el.isConnected,previous);await previous.dispose();
  await page.waitForFunction(f=>document.querySelector('[data-mobile-component-select]')?.value===f&&document.querySelector('#table-frame tr.selected')?.dataset.rowId?.startsWith(f+'|')&&document.querySelectorAll('#table-frame tr[data-row-id]').length>0,family);
  assert.equal(await mobile.inputValue(),family);
 }
 assert.equal(await page.locator('#table-frame tr[data-row-id^="SUPPORT|"]').count(),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:path.join(out,'support-mobile.png')});
 receipts.push({support:'mobile shelf',width:390});
 assert.deepEqual(errors,[]);console.log('T1_FLANGE_BROWSER',JSON.stringify({receipts:receipts.length,errors}));
}finally{await writeFile(path.join(out,'receipts.json'),JSON.stringify({receipts,errors},null,2));await browser.close();server.close();}
