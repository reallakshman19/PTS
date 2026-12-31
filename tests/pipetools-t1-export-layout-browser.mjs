import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,findBrowserExecutable} from './browserHarness.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.env.T1_EXPORT_EVIDENCE??path.resolve('.t1-export-browser');await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.PIPESPEC_SITE_ROOT?path.resolve(process.env.PIPESPEC_SITE_ROOT):undefined);
const local=process.env.PIPETOOLS_BROWSER_PATH?findBrowserExecutable():undefined;
const browser=await chromium.launch({headless:true,...(local?{executablePath:local,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),receipts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
async function query(q){await page.locator('#global-search').fill(q);await page.locator('#global-search').press('Enter');await page.waitForFunction(q=>document.querySelector('.search-query-pill')?.textContent.includes('"'+q+'"'),q);}
const quick=page.locator('[data-catalog-quick-dialog]');
async function openQuick(){await page.getByRole('button',{name:'Data & export',exact:true}).click();await quick.waitFor({state:'visible'});}
async function closeQuick(){await quick.locator('[data-quick-close]').click();await quick.waitFor({state:'hidden'});}
async function csv(mode,expected){
 const [download]=await Promise.all([page.waitForEvent('download'),quick.locator('[data-quick-'+mode+']').click()]);
 assert.equal(download.suggestedFilename(),'component-'+mode+'.csv');const filename=path.join(out,'component-'+mode+'-'+receipts.length+'.csv');await download.saveAs(filename);
 const text=(await readFile(filename,'utf8')).replace(/^\ufeff/,'');const lines=text.trim().split(/\r?\n/);const ids=[...new Set(lines.slice(1).map(l=>l.match(/^"([^"]+)"/)?.[1]))].sort();
 assert.equal(ids.length,expected);assert.ok(ids.every(Boolean));assert.match(lines[0],/Record ID/);receipts.push({mode,records:ids.length,propertyRows:lines.length-1,ids});
 return text;
}
async function selectFamily(family,width){
 if(width<=768)await page.locator('[data-mobile-component-select]').selectOption(family);
 else await page.locator('#dashboard-zone [data-group="component"][data-card="'+family+'"]').click();
 await page.waitForFunction(f=>document.querySelector('#dashboard-zone [data-group="component"][data-card="'+f+'"]')?.classList.contains('active')&&document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith(f+'|'),family);
}
async function measure(width,family){
 if(width>768){const toggle=page.locator('[data-pipespec-filter-toggle]');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();}
 const m=await page.evaluate(()=>{const strip=document.querySelector('.filter-strip .segment-row'),types=document.querySelector('.component-type-strip'),rib=document.querySelector('#mobile-component-ribbon'),canvas=document.querySelector('[data-pipespec-source-svg-host]');return {width:innerWidth,doc:document.documentElement.scrollWidth,filter:strip?.clientWidth,filterScroll:strip?.scrollWidth,typeHeight:types?.getBoundingClientRect().height,ribbon:rib?.clientWidth,ribbonScroll:rib?.scrollWidth,ribbonHeight:rib?.getBoundingClientRect().height,canvasHeight:canvas?.getBoundingClientRect().height};});
 assert.ok(m.doc<=width+2,'document overflow '+JSON.stringify(m));
 if(width>768)assert.ok(m.filterScroll<=m.filter+2,'filter strip overflow '+JSON.stringify(m));
 else{assert.ok(m.ribbonScroll<=m.ribbon+2,'mobile ribbon overflow '+JSON.stringify(m));assert.ok(m.ribbonHeight<=50,'mobile ribbon too tall');assert.ok(m.canvasHeight>=360,'mobile drawing lost height');}
 receipts.push({layout:family,...m});await page.screenshot({path:path.join(out,'layout-'+width+'-'+family+'.png')});
}
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
 await query('PIPE DN150 SCH40 CS');await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS6|SCH40');
 assert.equal(await page.locator('#inspector-panel').isVisible(),false);await openQuick();await page.screenshot({path:path.join(out,'desktop-data-export.png')});
 const selected=await csv('selected',1);assert.match(selected,/"odMm","OD","168.3","mm"/);assert.match(selected,/"wallMm"/);assert.match(selected,/PIPE\|NPS6\|SCH40/);
 await quick.locator('[data-quick-pin]').click();assert.match(await quick.locator('[data-quick-compare]').innerText(),/1\/4/);await closeQuick();
 await query('PIPE DN150');await page.waitForFunction(()=>document.querySelector('.search-query-pill')?.textContent.includes('50 matches'));await openQuick();await csv('filtered',50);await closeQuick();
 await query('PIPE DN150 8" SCH40');await page.waitForFunction(()=>document.querySelector('.search-query-pill')?.textContent.includes('0 review candidates'));await openQuick();assert.equal(await quick.locator('[data-quick-selected]').isEnabled(),false);assert.equal(await quick.locator('[data-quick-filtered]').isEnabled(),false);receipts.push({conflictExportsDisabled:true});await closeQuick();
 await query('PIPE DN150 SCH40 CS');await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS6|SCH40');
 await page.getByRole('button',{name:'Inspector',exact:true}).click();const handoff=page.locator('[data-handoff-target="bundle"]');assert.match(await handoff.innerText(),/Analysis \(2D \/ 3D\)/);await handoff.click();await page.locator('[data-bundle-active="loop"]').waitFor();const review=page.locator('details[data-n3-section="bundle-input-review-loop"]');await review.waitFor();if(!(await review.evaluate(el=>el.open)))await review.locator(':scope > summary').click();await page.waitForFunction(()=>document.querySelector('[data-resolved-section="Loop"]')?.textContent.includes('PIPE|NPS6|SCH40'));assert.match(await page.locator('[data-resolved-section="Loop"]').innerText(),/PIPE\|NPS6\|SCH40/);receipts.push({handoff:'Analysis',identity:'PIPE|NPS6|SCH40'});
 await page.getByRole('button',{name:'Pipe and Fitting data',exact:true}).click();if(await page.locator('#inspector-panel').isVisible())await page.locator('[data-inspector-close]').click();
 for(const width of [1920,1440,1024]){await page.setViewportSize({width,height:900});for(const f of ['PIPE','FLANGE','FITTING']){await selectFamily(f,width);await measure(width,f);}}
 for(const width of [390,320]){await page.setViewportSize({width,height:900});for(const f of ['PIPE','FLANGE','SUPPORT']){await selectFamily(f,width);await page.locator('[data-pipespec-source-svg-host]').waitFor({state:'visible'});await measure(width,f);}await selectFamily('PIPE',width);await query('PIPE DN150 SCH40 CS');await page.waitForFunction(()=>document.querySelector('#table-frame tr.selected')?.dataset.rowId==='PIPE|NPS6|SCH40');await openQuick();await csv('selected',1);await page.screenshot({path:path.join(out,'mobile-data-export-'+width+'.png')});await closeQuick();}
 assert.deepEqual(errors,[]);console.log('T1_EXPORT_BROWSER',JSON.stringify({receipts:receipts.length,errors}));
}finally{await writeFile(path.join(out,'receipts.json'),JSON.stringify({receipts,errors},null,2));await browser.close();server.close();}
