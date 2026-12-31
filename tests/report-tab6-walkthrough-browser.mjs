import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule,openBenchmarkReports} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out=process.env.REPORT_EVIDENCE_DIR??'.report-tab6';await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.REPORT_SITE_ROOT||undefined);
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
const errors=[],records={};page.on('pageerror',e=>errors.push(e.message));
const save=async(sel,name)=>{const event=page.waitForEvent('download');await page.locator(sel).click();const d=await event;const s=await readFile(await d.path(),'utf8');await writeFile(out+'/'+name+'.json',s);return JSON.parse(s)};
const runId=()=>page.locator('[data-active-project-validation]').getAttribute('data-project-validation-run');
const measure=()=>page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,projectTop:document.querySelector('[data-active-project-validation]').getBoundingClientRect().top,coverageTop:document.querySelector('[data-report-coverage]').getBoundingClientRect().top,headerHeight:document.querySelector('.pipe-span-header').getBoundingClientRect().height}));
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await selectBrowserModule(page,'Reports');
 await page.locator('#rep-run-validation').click();await page.locator('[data-project-validation-run]').waitFor();
 const first=await save('#rep-dl-summary','project-first');assert.equal(first.benchmarkStatus,'NOT_RUN');assert.equal(first.projectStatus,'EXECUTED');
 assert.equal(first.coverage.find(c=>c.id==='PIPE_SPAN').status,'NOT_RUN');
 await openBenchmarkReports(page);const both=await save('#rep-dl-json','reference-first');assert.equal(both.benchmarkStatus,'PASSED');assert.equal(both.benchmarkReport.cases.length,22);assert.equal(both.activeProjectValidation.runId,first.activeProjectValidation.runId);
 await page.locator('#rep-run-project').click();await page.waitForFunction(id=>document.querySelector('[data-active-project-validation]')?.dataset.projectValidationRun!==String(id),both.activeProjectValidation.runId);
 const project=await save('#rep-dl-json','project-only');assert.equal(project.benchmarkReport.runId,both.benchmarkReport.runId);assert.deepEqual(project.benchmarkReport,both.benchmarkReport);assert.ok(project.activeProjectValidation.runId>both.activeProjectValidation.runId);
 await page.locator('#rep-run-reference').click();await page.waitForFunction(id=>Number(document.querySelector('[data-validation-summary]')?.dataset.validationRun)>id,project.benchmarkReport.runId);
 const reference=await save('#rep-dl-json','reference-only');assert.deepEqual(reference.activeProjectValidation,project.activeProjectValidation);assert.ok(reference.benchmarkReport.runId>project.benchmarkReport.runId);
 const compact=await save('#rep-dl-summary','summary');assert.deepEqual(compact.activeProjectValidation.counts,reference.activeProjectValidation.counts);assert.equal(compact.qualification,'ADVISORY_ONLY');assert.deepEqual(compact.coverage,reference.coverage);
 for(const width of [1366,1024,390]){await page.setViewportSize({width,height:width===390?844:768});const m=await measure();assert.ok(m.projectTop<m.coverageTop);assert.ok(m.projectTop<700);assert.equal(m.scrollWidth,width);records[width]=m;await page.screenshot({path:out+'/report-'+width+'.png'});}
 await page.setViewportSize({width:1366,height:768});await selectBrowserModule(page,'Section Designer');await page.locator('[data-sd-preset]').selectOption('mixed3TierSupported');await selectBrowserModule(page,'Reports');await page.locator('[data-project-validation-stale="true"]').waitFor();
 assert.match(await page.locator('[data-active-project-validation] h4').textContent(),/historical.*STALE/i);
 const stale=await save('#rep-dl-json','stale');assert.equal(stale.projectStatus,'STALE');assert.deepEqual(stale.activeProjectValidation,reference.activeProjectValidation);
 await page.locator('#rep-run-project').click();await page.locator('[data-project-validation-stale="false"]').waitFor();const fresh=await save('#rep-dl-json','fresh');assert.equal(fresh.projectStatus,'EXECUTED');assert.ok(fresh.activeProjectValidation.runId>stale.activeProjectValidation.runId);assert.deepEqual(fresh.benchmarkReport,stale.benchmarkReport);
 await selectBrowserModule(page,'Settings');await page.locator('[data-formula-trace-mode]').selectOption('full');await selectBrowserModule(page,'Reports');const fullTrace=await save('#rep-dl-json','full-trace');assert.equal(fullTrace.formulaTraceVisibility,'full');assert.deepEqual(fullTrace.activeProjectValidation.counts,fresh.activeProjectValidation.counts);assert.deepEqual(fullTrace.coverage,fresh.coverage);
 assert.deepEqual(errors,[]);const receipt={status:'PASS',records,runIds:{initial:first.activeProjectValidation.runId,reference:both.benchmarkReport.runId,project:project.activeProjectValidation.runId,referenceOnly:reference.benchmarkReport.runId,fresh:fresh.activeProjectValidation.runId},benchmarkCases:22,signed:fresh.summary.signed,errors};await writeFile(out+'/tab6-receipt.json',JSON.stringify(receipt,null,2));console.log('TAB6_ACTUAL '+JSON.stringify(receipt));
}finally{await browser.close();await new Promise(r=>server.close(r));}
