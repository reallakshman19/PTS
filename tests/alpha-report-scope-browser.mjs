import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule,openBenchmarkReports} from './browserHarness.mjs';
const {server,port}=await startStaticServer();
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{})});
const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const exportJson=async selector=>{
 const pending=page.waitForEvent('download');await page.locator(selector).click();const d=await pending;
 const data=await readFile(await d.path(),'utf8');return {data:JSON.parse(data),bytes:data.length};
};
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');
 await selectBrowserModule(page,'Reports');
 const missing=(await exportJson('#rep-dl-summary')).data;
 assert.equal(missing.benchmarkStatus,'NOT_RUN');assert.equal(missing.projectStatus,'NOT_RUN');
 assert.match(await page.locator('#rep-dl-json').textContent(),/benchmarks not run/i);
 await page.locator('#rep-run-validation').click();
 await page.locator('[data-project-validation-run]').waitFor();
 const compact=await exportJson('#rep-dl-summary'),full=await exportJson('#rep-dl-json');
 assert.equal(compact.data.coverage.length,7);
 assert.equal(compact.data.coverage.find(c=>c.id==='PIPE_SPAN').status,'NOT_RUN');
 assert.deepEqual(compact.data.activeProjectValidation.counts,full.data.activeProjectValidation.counts);
 assert.ok(compact.bytes<full.bytes);
 await selectBrowserModule(page,'Section Designer');await page.locator('[data-sd-preset]').selectOption('mixed3TierSupported');
 await selectBrowserModule(page,'Reports');
 assert.equal((await exportJson('#rep-dl-summary')).data.projectStatus,'STALE');
 await openBenchmarkReports(page);const withReference=await exportJson('#rep-dl-json');
 assert.equal(withReference.data.benchmarkStatus,'PASSED');assert.equal(withReference.data.benchmarkReport.cases.length,22);
 assert.equal(withReference.data.projectStatus,'STALE');assert.ok(withReference.data.summary.signed.passed>0);
 await selectBrowserModule(page,'Settings');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('denied'))}}));
 await page.locator('#settings-copy-offsets').click();
 await page.waitForFunction(()=>document.querySelector('#settings-status-msg')?.textContent.includes('Clipboard unavailable'));
 const offsets=await exportJson('#settings-download-offsets');assert.ok(offsets.bytes>0);
 assert.deepEqual(errors,[]);
 console.log('PASS report coverage, locked benchmark scope, compact/full exports, stale input guard, clipboard failure and offset download');
}finally{await browser.close();await new Promise(r=>server.close(r));}
