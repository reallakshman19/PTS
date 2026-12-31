import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out=process.env.SETTINGS_EVIDENCE_DIR??'.settings-tab7';await mkdir(out,{recursive:true});
const {server,port}=await startStaticServer(process.env.SETTINGS_SITE_ROOT||undefined);
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']}:{})});
const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
const errors=[],records=[];page.on('pageerror',e=>errors.push(e.message));
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.ui.settings.v1')||'null'));
const offsets=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.dxf.sourceSvgOffsets.v1')||'{}').offsets||{});
const friction=page.locator('[data-bundle-default="frictionFactor"]'),theme=page.locator('[data-setting-field="theme"]'),status=page.locator('#settings-defaults-status');
const clickDialog=async(selector,accept)=>{const event=page.waitForEvent('dialog');const trigger=page.locator(selector).click();const d=await event;records.push({dialog:d.message(),accept});await(accept?d.accept():d.dismiss());await trigger;};
const waitFriction=value=>page.waitForFunction(v=>JSON.parse(localStorage.getItem('pipetools.ui.settings.v1')||'null')?.bundleDefaults.frictionFactor===v,value);
// Settings storage/theme update synchronously, while the form is replaced on
// the next scheduled render. Do not type into a form about to be discarded.
const waitFreshForm=async previous=>{try{await page.waitForFunction(el=>!el.isConnected,previous);await friction.waitFor({state:'visible'});}finally{await previous.dispose();}};
const saveFriction=async value=>{const previous=await friction.elementHandle();await page.locator('#settings-save-btn').click();await waitFriction(value);await waitFreshForm(previous);assert.equal(await friction.inputValue(),String(value));};
try{
 await page.goto('http://127.0.0.1:'+port+'/pipetools/');await selectBrowserModule(page,'Settings');
 const previousThemeForm=await friction.elementHandle();await theme.selectOption('light');await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');await waitFreshForm(previousThemeForm);assert.equal(await theme.inputValue(),'light');
 await friction.fill('0.42');await saveFriction(0.42);
 const saved=await prefs();await friction.fill('');assert.equal(await friction.inputValue(),'');await page.locator('#settings-save-btn').click();assert.match(await status.textContent(),/No defaults changed/);assert.equal(await friction.getAttribute('aria-invalid'),'true');assert.deepEqual(await prefs(),saved);records.push({blankRejected:true});
 await friction.fill('0');assert.equal(await friction.inputValue(),'0');await page.locator('#settings-save-btn').click();assert.match(await status.textContent(),/Confirm explicit zero/);assert.deepEqual(await prefs(),saved);
 await page.locator('[data-zero-friction-accept]').check();await saveFriction(0);records.push({explicitZero:true});
 await page.reload();await selectBrowserModule(page,'Settings');assert.equal(await friction.inputValue(),'0');assert.equal(await theme.inputValue(),'light');
 await friction.fill('0.55');await clickDialog('#settings-reset-btn',false);assert.equal(await friction.inputValue(),'0.55');assert.equal((await prefs()).bundleDefaults.frictionFactor,0);await clickDialog('#settings-reset-btn',true);await page.waitForFunction(()=>document.querySelector('[data-bundle-default="frictionFactor"]')?.value==='0.3');assert.equal(await theme.inputValue(),'dark');
 await selectBrowserModule(page,'PipeSpec DB');await page.locator('#dashboard-zone .card-btn[data-card="PIPE"]').click();await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('PIPE|'));
 const row=page.locator('#table-frame tr[data-row-id]').first();await row.click();const id=await row.getAttribute('data-row-id');
 await page.waitForFunction(id=>{const p=document.querySelector('#source-svg-panel');return p?.querySelector('.source-svg-viewport > svg[data-selected-row-id]')?.dataset.selectedRowId===id&&p.dataset.currentSourceCode&&Number(p.dataset.svgScale)>0;},id);
 const menu=page.locator('[data-drawing-more]');if(!await menu.evaluate(e=>e.open))await menu.locator('summary').click();
 const save=page.locator('#source-svg-panel [data-detail-action="svg-fix-offset"]');await save.click();await page.waitForFunction(()=>Object.keys(JSON.parse(localStorage.getItem('pipetools.dxf.sourceSvgOffsets.v1')||'{}').offsets||{}).length>0);
 const original=await offsets();await selectBrowserModule(page,'Settings');const event=page.waitForEvent('download');await page.locator('#settings-download-offsets').click();const d=await event;const data=JSON.parse(await readFile(await d.path(),'utf8'));assert.deepEqual(data.offsets,original);await writeFile(out+'/offset-backup.json',JSON.stringify(data,null,2));
 await clickDialog('#settings-clear-offsets',false);assert.deepEqual(await offsets(),original);
 await clickDialog('#settings-clear-offsets',true);await page.waitForFunction(()=>document.querySelector('#settings-clear-offsets')?.disabled);assert.deepEqual(await offsets(),{});assert.match(await page.locator('#settings-status-msg').textContent(),/Cleared 1 local/);
 for(const width of [1366,1024,390]){await page.setViewportSize({width,height:width===390?844:768});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);await page.screenshot({path:out+'/settings-'+width+'.png'});records.push({width,overflow:0});}
 assert.deepEqual(errors,[]);const receipt={status:'PASS',records,errors};await writeFile(out+'/tab7-receipt.json',JSON.stringify(receipt,null,2));console.log('TAB7_ACTUAL '+JSON.stringify(receipt));
}finally{await browser.close();await new Promise(r=>server.close(r));}
