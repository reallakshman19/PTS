import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,findBrowserExecutable,selectAnalysisTool} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.env.T1_SECTION_EVIDENCE??path.resolve('.t1-section-browser');await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.PIPESPEC_SITE_ROOT?path.resolve(process.env.PIPESPEC_SITE_ROOT):undefined);
const local=process.env.PIPETOOLS_BROWSER_PATH?findBrowserExecutable():undefined;
const browser=await chromium.launch({headless:true,...(local?{executablePath:local,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1440,height:900}}),receipts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
const near=(a,b)=>assert.ok(Math.abs(a-b)<Math.max(1,Math.abs(b))*1e-8,`${a} != ${b}`);
async function check(label,id,d,t,imperial=false){
 const review=page.locator('details[data-n3-section^="bundle-input-review-"]').first();await review.waitFor();if(!(await review.evaluate(el=>el.open)))await review.locator(':scope > summary').click();
 const loc=page.locator('[data-resolved-section]').filter({hasText:label}).first();await loc.waitFor({state:'visible'});
 await page.waitForFunction(({label,imperial})=>Array.from(document.querySelectorAll('[data-resolved-section]')).some(el=>el.dataset.resolvedSection.includes(label)&&el.textContent.includes(imperial?'in⁴':'mm⁴')),{label,imperial});
 const text=await loc.innerText();assert.ok(text.includes(id),text);
 const f=imperial?25.4:1,unit=imperial?'in':'mm';
 const n=name=>Number(text.match(new RegExp(name+' ([0-9.eE+-]+) '+unit))?.[1]);
 near(n('OD'),d/f);near(n('Wall'),t/f);near(n('ID'),(d-2*t)/f);near(n('Bending I'),Math.PI/64*(d**4-(d-2*t)**4)/f**4);
 receipts.push({label,id,d,t,imperial,text});
}
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
 for(const [q,id,d,t] of [
 ['PIPE DN100 SCH40','PIPE|NPS4|SCH40',114.3,6.02],
 ['PIPE DN150 SCH80','PIPE|NPS6|SCH80',168.3,10.97],
 ['PIPE DN150 A312 TP304 SCH40S','PIPE|NPS6|SCH40S|MATA312TP304',168.3,7.11],
 ['PIPE DN150 SCH40 CS','PIPE|NPS6|SCH40',168.3,7.11]]){
  await page.locator('#global-search').fill(q);await page.locator('#global-search').press('Enter');await page.waitForFunction(id=>document.querySelector('#table-frame tr.selected')?.dataset.rowId===id,id);
  if(!(await page.locator('#inspector-panel').isVisible()))await page.getByRole('button',{name:'Inspector',exact:true}).click();
  const nominal=page.locator('[data-catalog-nominal-section]');await nominal.waitFor();const text=await nominal.innerText();assert.match(text,/DERIVED_VALUE/);assert.match(text,/mm⁴/);
  if(id==='PIPE|NPS6|SCH40')assert.match(await page.locator('[data-fact-path="momentOfInertiaSource"]').first().innerText(),/unit unverified/);
  await nominal.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'source-'+receipts.length+'.png')});
  await page.locator('[data-handoff-target="bundle"]').click();await page.locator('[data-bundle-active="loop"]').waitFor();await check('Loop',id,d,t);
  await page.locator('[data-bundle-resolved-sections]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'receipt-'+receipts.length+'.png')});
  if(id!=='PIPE|NPS6|SCH40')await page.getByRole('button',{name:'Pipe and Fitting data',exact:true}).click();
 }
 const sel=page.locator('[data-loop-field="sch"]');const opt=await sel.locator('option').evaluateAll(options=>options.find(o=>/^80(?:\.0)?$/.test(o.value))?.value);
 assert.ok(opt);await sel.selectOption(opt);await page.waitForFunction(()=>document.querySelector('[data-resolved-section="Loop"]')?.textContent.includes('Wall 10.97 mm'));
 await check('Loop','PIPE|NPS6|SCH80',168.3,10.97);assert.match(await page.locator('.handoff-banner').innerText(),/transfer history/);
 await page.locator('[data-bundle-unit-toggle]').click();await check('Loop','PIPE|NPS6|SCH80',168.3,10.97,true);await page.locator('[data-bundle-unit-toggle]').click();await check('Loop','PIPE|NPS6|SCH80',168.3,10.97);
 await page.reload();await page.locator('[data-resolved-section="Loop"]').waitFor({state:'attached'});await check('Loop','PIPE|NPS6|SCH80',168.3,10.97);
 await selectAnalysisTool(page,'rack');await page.locator('[data-bundle-active="rack"]').waitFor();await check('Rack line','PIPE|NPS6|SCH40',168.3,7.11);
 await page.locator('[data-bundle-resolved-sections]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'rack-preserved.png')});
 await page.locator('[data-bundle-clear-handoff]').click();await page.locator('.handoff-banner').waitFor({state:'detached'});await check('Rack line','PIPE|NPS6|SCH40',168.3,7.11);
 for(const width of [1024,390]){await page.setViewportSize({width,height:900});await page.locator('[data-bundle-resolved-sections]').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no horizontal document overflow '+width);await page.screenshot({path:path.join(out,'rack-'+width+'.png')});}
 assert.deepEqual(errors,[]);console.log('T1_SECTION_BROWSER',JSON.stringify({receipts:receipts.length,errors}));
}finally{await writeFile(path.join(out,'receipts.json'),JSON.stringify({receipts,errors},null,2));await browser.close();server.close();}
