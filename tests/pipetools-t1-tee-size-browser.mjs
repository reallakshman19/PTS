import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,findBrowserExecutable} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.env.T1_TEE_EVIDENCE??path.resolve('.t1-tee-browser');await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.PIPESPEC_SITE_ROOT?path.resolve(process.env.PIPESPEC_SITE_ROOT):undefined);
const local=process.env.PIPETOOLS_BROWSER_PATH?findBrowserExecutable():undefined;
const browser=await chromium.launch({headless:true,...(local?{executablePath:local,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1440,height:900}}),receipts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
const red='FITTING|TEE_REDUCING|NPS4x2|SCH40|METRIC',equal='FITTING|TEE_STRAIGHT|NPS4|SCH40|METRIC';
async function query(q){await page.locator('#global-search').fill(q);await page.locator('#global-search').press('Enter');await page.waitForFunction(q=>document.querySelector('.search-query-pill')?.textContent.includes('"'+q+'"'),q);return page.locator('.search-query-pill').innerText();}
async function exact(id,run,branch){
 await page.waitForFunction(id=>document.querySelector('#table-frame tr.selected')?.dataset.rowId===id,id);
 const row=await page.locator('#table-frame tr.selected').innerText();assert.match(row,new RegExp('Run NPS '+run+' × Branch NPS '+branch.replace(/[.*+?^${\}()|[\]\\]/g,'\\$&')));
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-selected-drawing-identity]')?.textContent.includes('Run NPS'));
 if(!(await page.locator('#inspector-panel').isVisible()))await page.getByRole('button',{name:'Inspector',exact:true}).click();
 const text=await page.locator('#inspector-panel').innerText();assert.ok(text.includes('Run NPS '+run+' × Branch NPS '+branch));receipts.push({id,row});
 await page.screenshot({path:path.join(out,'exact-'+receipts.length+'.png')});await page.locator('[data-inspector-close]').click();
}
async function choice(){
 const pill=await query('TEE 4" SCH40');assert.match(pill,/6 options$/);
 assert.equal(await page.locator('#table-frame tr.selected').count(),0);
 const choices=await page.locator('[data-facet-group="nps"] [data-facet-value]').evaluateAll(nodes=>nodes.map(n=>n.dataset.facetValue));assert.equal(choices.length,6);assert.ok(choices.includes('4x4')&&choices.includes('4x2'));
 await page.locator('[data-tee-selection-required]').waitFor();receipts.push({q:'TEE 4" SCH40',choices,selected:null});
}
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
 await choice();const strip=page.locator('#dashboard-zone .component-type-strip');const height=await strip.evaluate(el=>el.getBoundingClientRect().height);assert.ok(height<115,'Relevant tee type choices must not consume several hundred pixels of canvas height');receipts.push({desktopComponentStripHeight:height});await page.screenshot({path:path.join(out,'generic-tee-no-preselection.png')});
 await page.locator('[data-facet-key="nps"][data-facet-value="4x2"]').click();await exact(red,'4','2');
 await choice();await page.locator('[data-facet-key="nps"][data-facet-value="4x4"]').click();await exact(equal,'4','4');
 await choice();await page.locator('[data-facet-key="subtype"][data-facet-value="TEE_STRAIGHT"]').click();await exact(equal,'4','4');
 await choice();await page.locator('#table-frame tr[data-row-id="'+red+'"]').click();await exact(red,'4','2');
 for(const [q,id,run,branch] of [['TEE 4" 2" SCH40',red,'4','2'],['TEE BRANCH 2" RUN 4" SCH40',red,'4','2'],['TEE 4x4 SCH40',equal,'4','4'],['TEE 4x1 1/2 SCH40','FITTING|TEE_REDUCING|NPS4x1+1/2|SCH40|METRIC','4','1 1/2']]){
  assert.match(await query(q),/1 match$/);await exact(id,run,branch);
 }
 for(const [q,reason] of [
 ['TEE 2x4 SCH40','branch cannot exceed run'],['REDUCING TEE 4x4 SCH40','smaller branch'],['EQUAL TEE 4x2 SCH40','equal run and branch'],
 ['TEE BRANCH 2" SCH40','requires an explicit run size'],['PIPE DN150 8" SCH40','DN 200'],['TEE DN50 4x2 SCH40','DN 100'],['PIPE DN25 1/2" SCH40','DN 15']]){
  const pill=await query(q);assert.match(pill,/0 review candidates/);assert.equal(await page.locator('#table-frame tr[data-row-id]').count(),0);
  const strip=await page.locator('[data-search-strip]').innerText();assert.ok(strip.includes(reason),q+' '+strip);receipts.push({q,reason,pill});await page.screenshot({path:path.join(out,'conflict-'+receipts.length+'.png')});
 }
 await query('PIPE DN150 8" SCH40');await page.locator('[data-resolve-size-conflict="dn"]').click();await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS6|SCH40');receipts.push({conflictResolution:'keep DN150',actual:'PIPE|NPS6|SCH40'});
 await query('PIPE DN150 8" SCH40');await page.locator('[data-resolve-size-conflict="nps"]').click();await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS8|SCH40');receipts.push({conflictResolution:'keep NPS8',actual:'PIPE|NPS8|SCH40'});
 assert.match(await query('PIPE DN15 1/2" SCH40'),/1 match$/);await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS0+1/2|SCH40');receipts.push({q:'PIPE DN15 1/2" SCH40',actual:'PIPE|NPS0+1/2|SCH40'});
 for(const width of [1024,390]){await page.setViewportSize({width,height:900});await choice();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:path.join(out,'tee-'+width+'.png')});receipts.push({width,overflow:false});}
 assert.deepEqual(errors,[]);console.log('T1_TEE_BROWSER',JSON.stringify({receipts:receipts.length,errors}));
}finally{await writeFile(path.join(out,'receipts.json'),JSON.stringify({receipts,errors},null,2));await browser.close();server.close();}
