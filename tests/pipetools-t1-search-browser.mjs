import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,findBrowserExecutable} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.env.T1_SEARCH_EVIDENCE??path.resolve('.t1-search-browser');await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.PIPESPEC_SITE_ROOT?path.resolve(process.env.PIPESPEC_SITE_ROOT):undefined);
const local=process.env.PIPETOOLS_BROWSER_PATH?findBrowserExecutable():undefined;
const browser=await chromium.launch({headless:true,...(local?{executablePath:local,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1440,height:900}}),receipts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
const cases=[
 ['E01','PIPE DN150 SCH40 CS',1,false,'PIPE|NPS6|SCH40'],
 ['E02','PIPE 6" SCH40',1,false],['E03','PIPE DN100 SCH40',1,false],['E04','PIPE DN150 SS',16,false],
 ['E05','FLANGE 6" CL150 RF WN',1,false],['E06','FLANGE 6" CL150 RTJ WN',1,false],
 ['E07','GATE 8" FL 300#',1,false],['E08','GLOBE 4" CL150 RF',1,false],
 ['E09','BALL 2" CL150 RF',1,false],['E10','CHECK 4" CL150 RF',1,false],
 ['E11','CONCENTRIC REDUCER 6" 4"',17,false],['E12','ECCENTRIC REDUCER 6" 4"',17,false],
 ['E13','90 ELBOW LR 6" SCH40',1,false],['E14','GASKET 6" CL150 RF',2,false],['E15','OLET 6" SCH40',0,false],
 ['A01','FLANGE 6" CL150 RF RTJ',2,true],['A02','GATE BALL 8"',6,true],
 ['A03','PIPE DN150 ASTM A106',50,true],['A04','PIPE DN150 CS SS',16,true],
 ['A05','PIPE DN150 SCH40 SCH80',0,true],['A06','FLANGE 6" CL150 CL300 RF',0,true],
 ['A07','PIPE DN150 8" SCH40',0,false],['A08','FLANGE 6" WN SO',14,true],
 ['A09','REDUCER CONCENTRIC ECCENTRIC 6" 4"',17,true],['A10','GATE 6" BW RF',0,true],
 ['N01','QZXUNKNOWN',0,false],['N02','PIPE DN99999 SCH40',0,false],
 ['N03','FLANGE 6" CL99999 RF',0,false],['N04','PIPE 6" SCH9999',0,false],['N05','GATE 999" CL150 RF',0,false],
 ['M01','PIPE DN150 ASTM A312 TP304 SCH40S',1,false,'PIPE|NPS6|SCH40S|MATA312TP304'],
 ['M02','PIPE DN150 TP304L SCH40S',1,false,'PIPE|NPS6|SCH40S|MATA312TP304L'],
 ['M03','PIPE DN150 A790 S31803 SCH40S',1,false,'PIPE|NPS6|SCH40S|MATA790S31803'],
 ['M04','PIPE DN150 CS A312 TP304',0,true],
 ['R01','REDUCER 4x6 SCH40',0,true],['R02','ECCENTRIC REDUCER 6" TO 4" SCH40',1,false,'REDUCER|ECCENTRIC|NPS6|NPS4|SCH40']
];
async function search(q){const t=performance.now();await page.locator('#global-search').fill(q);await page.locator('#global-search').press('Enter');await page.waitForFunction(q=>document.querySelector('.search-query-pill')?.textContent.includes('"'+q+'"'),q);return Math.round(performance.now()-t);}
async function receipt(id,q,count,review,identity){
 if(await page.locator('#inspector-panel').isVisible())await page.locator('[data-inspector-close]').click();
 const elapsedMs=await search(q);const pill=await page.locator('.search-query-pill').innerText();const selected=await page.locator('#table-frame tr.selected').count()?await page.locator('#table-frame tr.selected').getAttribute('data-row-id'):null;
 const actual=Number(pill.match(/·\s*(\d+)\s+(?:match|review candidate)/)?.[1]);
 receipts.push({id,q,pill,actual,selected,elapsedMs});assert.equal(actual,count,id+' '+pill);assert.equal(pill.includes('review candidate'),review,id+' review status');if(identity)assert.equal(selected,identity,id+' exact source row');
 if(['E01','E04','E11','E12','A04','M01','M03','M04','R01','R02'].includes(id))await page.screenshot({path:path.join(out,id+'.png')});
}
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
 for(const args of cases)await receipt(...args);
 await search('PIPE DN150 SS SCH40S');await page.locator('[data-facet-key="materialGrade"][data-facet-value="A312 TP304"]').click();await page.waitForFunction(()=>document.querySelector('.search-query-pill')?.textContent.includes('A312 TP304')&&document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS6|SCH40S|MATA312TP304');receipts.push({id:'F01',selected:await page.locator('#table-frame tr.selected').getAttribute('data-row-id')});
 await page.locator('[data-remove-facet="schedule"]').click();await page.waitForFunction(()=>document.querySelector('.search-query-pill')?.textContent.includes('A312 TP304')&&!document.querySelector('[data-remove-facet="schedule"]'));assert.match(await page.locator('.search-query-pill').innerText(),/4 matches/);
 await search('PIPE DN150 CS SS SCH40S');assert.equal(await page.locator('[data-remove-facet="schedule"]').count(),0,'unresolved queries require explicit edit');await search('PIPE DN150 CS SS');assert.match(await page.locator('.search-query-pill').innerText(),/review candidate/);await page.getByRole('button',{name:'Inspector',exact:true}).click();assert.equal(await page.locator('[data-handoff-target="pipe-span"]').isEnabled(),false);receipts.push({id:'F02',pill:await page.locator('.search-query-pill').innerText(),held:true});await page.locator('[data-inspector-close]').click();
 for(const [id,q,identity,material,od,wall] of [['H01','PIPE DN150 SCH40 CS','PIPE|NPS6|SCH40','CS',168.3,7.11],['H02','PIPE DN150 A312 TP304 SCH40S','PIPE|NPS6|SCH40S|MATA312TP304','SS',168.3,7.11],['H03','PIPE DN150 A790 S31803 SCH40S','PIPE|NPS6|SCH40S|MATA790S31803','UNSPECIFIED',168.3,7.11]]){
  await search(q);assert.equal(await page.locator('#table-frame tr.selected').getAttribute('data-row-id'),identity);if(!(await page.locator('#inspector-panel').isVisible()))await page.getByRole('button',{name:'Inspector',exact:true}).click();
  assert.equal(await page.locator('[data-handoff-target="pipe-span"]').isEnabled(),true);await page.locator('[data-handoff-target="pipe-span"]').click();await page.waitForFunction(()=>document.querySelector('.app-shell')?.dataset.activeModule==='Pipe Span');await page.locator('#span-odMm').waitFor({state:'visible'});assert.equal(Number(await page.locator('#span-odMm').inputValue()),od);assert.equal(Number(await page.locator('#span-thicknessMm').inputValue()),wall);assert.equal(await page.locator('#span-material').inputValue(),material);
  receipts.push({id,identity,od,wall,material,banner:await page.locator('.handoff-banner').innerText()});await page.screenshot({path:path.join(out,id+'.png')});await page.getByRole('button',{name:'Pipe and Fitting data',exact:true}).click();
 }
 assert.deepEqual(errors,[]);console.log('T1_BROWSER',JSON.stringify({receipts:receipts.length,errors,primary:30}));
}finally{await writeFile(path.join(out,'receipts.json'),JSON.stringify({receipts,errors},null,2));await browser.close();server.close();}
