import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,selectBrowserModule,selectAnalysisTool} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const evidence=process.env.ANALYSIS_SCREENSHOT_DIR??'analysis-screenshots';
await mkdir(evidence,{recursive:true});
const {server,port}=await startStaticServer(process.env.ANALYSIS_SITE_ROOT);
const launchOptions={headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})};
const browser=await chromium.launch(launchOptions);let mobileBrowser=null;
const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(60000);
const url='http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1',errors=[],records=[];
page.on('pageerror',e=>errors.push(e.message));
const $=s=>page.locator(s).first();
const at=async(s)=>{const el=$(s);await el.waitFor({state:'attached'});return el;};
async function reveal(el){const closed=el.locator('xpath=ancestor::details[not(@open)]');while(await closed.count()){await closed.first().locator(':scope > summary').click();}await el.waitFor({state:'visible'});}
async function edit(s,v,select=false){
 const e=await at(s);await reveal(e);if(await e.inputValue()===String(v))return;
 const old=await e.elementHandle();if(select)await e.selectOption(String(v));else{await e.fill(String(v));await e.press('Tab');}
 await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();
}
const scr=k=>'[data-scr-field="'+k+'"]',loop=k=>'[data-loop-field="'+k+'"]',simp=k=>'[data-simp-field="'+k+'"]';
const metric=async(label)=>parseFloat((await page.locator('#solver-results .solver-metrics div').filter({has:page.locator('dt',{hasText:label})}).first().locator('dd').innerText()).replaceAll(',',''));
const num=async(s)=>parseFloat((await $(s).innerText()).replaceAll(',',''));
const check=(actual,expected,tolerance,label)=>{assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,label+': '+actual+' != '+expected);records.push({label,actual,expected,error:actual-expected,tolerance});};
const shot=async n=>page.screenshot({path:path.join(evidence,n+'.png')});
const choose=async(s,re)=>{const el=await at(s);const v=await el.locator('option').evaluateAll((a,pattern)=>a.find(o=>new RegExp(pattern).test(o.value)&&!o.disabled)?.value,re.source);assert.ok(v,'available option '+s);await edit(s,v,true);};
try {
 await page.goto(url,{waitUntil:'domcontentloaded'});await selectBrowserModule(page,'2D Bundle Calc');await selectAnalysisTool(page,'screening2d');
 await edit(scr('mode'),'CANTILEVER_END_LOAD',true);
 await edit(scr('odIn'),100);await edit(scr('wtIn'),5);await edit(scr('legB_ft'),2);await edit(scr('load_lbf'),1000);await edit(scr('modulusPsi'),200000);await edit(scr('allowablePsi'),200);
 const I=Math.PI/64*(100**4-90**4),Z=I/50,L=2000,E=200000,P=1000,q=1;
 for(const [name,v] of [['Bending moment',P*L/1000],['Bending stress',P*L/Z],['Deflection',P*L**3/(3*E*I)]])check(await metric(name),v,.001,'Cantilever '+name);
 await shot('tab4-cantilever');
 await edit(scr('allowablePsi'),1);assert.match(await $('#solver-results .bundle-status-pill').innerText(),/FAILED/);
 await edit(scr('allowablePsi'),200);await edit(scr('wtIn'),60);
 assert.equal(await $(scr('wtIn')).getAttribute('aria-invalid'),'true');assert.match(await $('#solver-results .bundle-status-pill').innerText(),/INVALID INPUT/);
 assert.equal(await page.locator('#solver-results .solver-metrics').count(),0);assert.equal(await page.locator('[data-formula-trace-frame]').count(),0);
 await $('[data-solver-target="screening-wtIn"]').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'screening-wtIn');await shot('tab4-invalid-wall');
 await edit(scr('wtIn'),5);await $('[data-bundle-review-inputs="screening2d"]').click();await $('[data-bundle-input-review-status="reviewed"]').waitFor();
 await edit(scr('load_lbf'),1200);await $('[data-bundle-input-review-status="unreviewed"]').waitFor();
 await edit(scr('mode'),'SIMPLE_SPAN_DISTRIBUTED',true);await edit(scr('w_lbf_ft'),1000);
 for(const [name,v] of [['Bending moment',q*L**2/8/1000],['Bending stress',q*L**2/8/Z],['Deflection',5*q*L**4/(384*E*I)]])check(await metric(name),v,.001,'Simply supported UDL '+name);
 await shot('tab4-udl');
 // Free thermal motion is not a loaded restrained design. The stress must be zero.
 for(const mode of ['L_SHAPE','Z_SHAPE']){
  await edit(scr('mode'),mode,true);await edit(scr('legA_ft'),3);await edit(scr('legB_ft'),6);await edit(scr('tInstallF'),20);await edit(scr('tOperateF'),100);await edit(scr('restraintPolicy'),'FREE_EXPANSION',true);
  check(await metric('Screening stress'),0,.001,mode+' free thermal stress');
 }
 await selectAnalysisTool(page,'loop');await choose(loop('nps'),/^4$/);await choose(loop('sch'),/^(40|40\.0|STD)$/);await edit(loop('s'),12);await edit(loop('h'),3);await edit(loop('w'),4);await edit(loop('temp'),100);await edit(loop('installTemp'),20);await edit(loop('endRestraint'),'FREE',true);
 for(const shape of ['L','Z','U']){await edit(loop('shape'),shape,true);check(await num('#loop_out_stress_a'),0,.05,'Physical '+shape+' free stress');check(await num('#loop_out_fx'),0,.5,'Physical '+shape+' free axial force');}
 await edit(loop('endRestraint'),'ANCHOR',true);await edit(loop('temp'),20);check(await num('#loop_out_stress_a'),0,.05,'Equal temperature anchored loop stress');check(await num('#loop_out_fx'),0,.5,'Equal temperature anchored loop force');
 await shot('tab4-loop');
 await selectAnalysisTool(page,'simp');
 while(await page.locator('[data-simp-seg-id]').count()>1){const last=page.locator('[data-simp-seg-id]').last();await last.locator(':scope > summary').click().catch(()=>{});const del=last.locator('[data-simp-del]');await reveal(del);await del.click();await page.waitForTimeout(150);}
 await choose(simp('nps'),/^4$/);await choose(simp('sch'),/^(40|40\.0|STD)$/);
 await edit(simp('startRestraint'),'ANCHOR',true);await edit(simp('endRestraint'),'FREE',true);await edit(simp('thermalMode'),'MECHANICAL_ONLY',true);await edit(simp('gravityMode'),'OFF',true);
 await edit('[data-simp-seg-field="axis"]','X',true);await edit('[data-simp-seg-field="len"]',1.5);await edit(simp('endForceXN'),1000);
 const record=page.locator('[data-n3-section="engineering-record"]');
 await record.waitFor({state:'attached',timeout:60000});
 if(!await record.evaluate(el=>el.open))await record.locator(':scope > summary').click();
 const [dl]=await Promise.all([page.waitForEvent('download'),record.locator('[data-engineering-export="json"]').click()]);
 const f=path.join(evidence,'tab4-axial-record.json');await dl.saveAs(f);const r=JSON.parse(await readFile(f,'utf8'));
 const A=Math.PI*6.02*(114.3-6.02);
 const rx=r.outputs.reactions.find(x=>Math.abs(x.forceN?.[0]??0)>1);assert.ok(rx);
 assert.equal(r.signConvention.frameReaction,'SUPPORT_ON_PIPE');
 assert.equal(r.signConvention.exportedWrench,'PIPE_ON_SUPPORT_OR_EQUIPMENT');
 assert.equal(rx.source,'PIPE_ON_EQUIPMENT');
 const native=r.result.results.nodeResults.N0.reaction;
 check(native[0],-1000,1e-6,'3D support-on-pipe signed reaction X');
 check(rx.forceN[0],1000,1e-6,'3D pipe-on-equipment transfer X');
 check(rx.forceN[1],0,1e-6,'3D transferred reaction Y');check(rx.forceN[2],0,1e-6,'3D transferred reaction Z');
 const member=Object.values(r.result.results.memberResults)[0], E3=r.geometry.segments[0].meta.modulusMPa;
 check(member.stations[0].nominalEquivalentStressMPa,1000/A,1e-9,'3D axial stress full receipt');
 check(r.result.results.nodeResults.N1.displacement[0],1000*1500/(E3*A),1e-9,'3D axial displacement conditional on declared material E');
 check(await num('#simp_out_max_se'),1000/A,.05,'3D axial stress displayed');
 await shot('tab4-3d-axial');
 await selectAnalysisTool(page,'rack');await page.locator('#rack_out_status').waitFor();assert.match(await $('#rack_out_status').innerText(),/PARTIAL|PASS|FAIL/);
 const count=await page.locator('[data-rack-row-id]').count();await $('#rack_btn_add_row').click();await page.waitForFunction(n=>document.querySelectorAll('[data-rack-row-id]').length===n+1,count);
 await shot('tab4-batch-rack');
 // Fresh mobile page checks default concise disclosure and user-controlled persistence.
 await browser.close();mobileBrowser=await chromium.launch(launchOptions);
 const mobile=await mobileBrowser.newPage({viewport:{width:390,height:844}});mobile.on('pageerror',e=>errors.push(e.message));mobile.setDefaultNavigationTimeout(90000);await mobile.goto(url,{waitUntil:'domcontentloaded'});await selectBrowserModule(mobile,'2D Bundle Calc');await selectAnalysisTool(mobile,'screening2d');
 const disclosure=mobile.locator('details[data-n3-section="bundle-input-review-screening2d"]');
 assert.equal(await disclosure.evaluate(el=>el.open),false);
 const compact=await mobile.locator('[data-bundle-input-review-status]').boundingBox();
 await disclosure.locator('summary').click();const expanded=await mobile.locator('[data-bundle-input-review-status]').boundingBox();assert.ok(expanded.height>compact.height);
 const mobileMode=mobile.locator('[data-scr-field="mode"]');
 const chooseMobile=async v=>{const old=await mobileMode.elementHandle();await mobileMode.selectOption(v);await mobile.waitForFunction(n=>!n.isConnected,old);await old.dispose();};
 await chooseMobile('Z_SHAPE');assert.equal(await disclosure.evaluate(el=>el.open),true);
 await disclosure.locator('summary').click();await chooseMobile('L_SHAPE');assert.equal(await disclosure.evaluate(el=>el.open),false);
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await mobile.screenshot({path:path.join(evidence,'tab4-mobile-review.png')});
 records.push({label:'Mobile review disclosure',collapsed:compact.height,expanded:expanded.height,persistent:true});
 await mobile.close();assert.deepEqual(errors,[]);console.log('TAB4_ACTUAL '+JSON.stringify({status:'PASS',records,errors}));
}finally{await writeFile(path.join(evidence,'tab4-actual-receipts.json'),JSON.stringify({records,errors},null,2));await mobileBrowser?.close();await browser.close();server.close();}
