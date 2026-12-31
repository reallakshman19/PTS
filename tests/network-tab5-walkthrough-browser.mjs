import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace,selectBrowserModule,revealNetworkSourceControl} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const evidence=process.env.NETWORK_EVIDENCE_DIR??'network-walkthrough';
await mkdir(evidence,{recursive:true});
const {server,port}=await startStaticServer(process.env.NETWORK_SITE_ROOT);
const browser=await chromium.launch({headless:true,...(process.env.ANALYSIS_CHROMIUM_PATH?{executablePath:process.env.ANALYSIS_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(90000);
const base='http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1';
const records=[],errors=[],effort={clicks:0,selects:0,fields:0,dialogs:0,downloads:0,filesOpened:0};
page.on('pageerror',e=>errors.push(e.message));
const $=s=>page.locator(s).first();
async function reveal(el){await el.waitFor({state:'attached'});const closed=el.locator('xpath=ancestor::details[not(@open)]');while(await closed.count()){await closed.first().locator(':scope > summary').click();effort.clicks++;}await el.waitFor({state:'visible'});}
async function click(s){const el=typeof s==='string'?$(s):s;await reveal(el);await el.click();effort.clicks++;}
async function edit(s,v,select=false){const el=typeof s==='string'?$(s):s;await reveal(el);if(await el.inputValue()===String(v))return;const old=await el.elementHandle();
 if(select){await el.selectOption(String(v));effort.selects++;}else {await el.fill(String(v));await el.press('Tab');effort.fields++;}
 if((await el.getAttribute('id'))?.startsWith('n3d-'))await page.waitForTimeout(180);else await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();}
const node=(id,k)=>'[data-route-node="'+id+'"] [data-route-node-field="'+k+'"]',member=(id,k)=>'[data-route-member="'+id+'"] [data-route-member-field="'+k+'"]',frame=k=>'[data-n3-frame="'+k+'"]';
const boundary=k=>'[data-n3-load="'+k+'"]',caseField=(i,k)=>'[data-n3-case-row="'+i+'"] [data-n3-case="'+k+'"]';
const near=(label,actual,expected,tol=1e-7)=>{assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol*Math.max(1,Math.abs(expected)),label+' '+actual+' != '+expected);records.push({label,actual,expected,error:actual-expected,tolerance:tol});};
const shot=async n=>page.screenshot({path:path.join(evidence,n+'.png')});
async function waitResult(){await page.waitForFunction(()=>{const h=document.querySelector('[data-static-execution]');return h?.dataset.staticPending==='false'&&!!document.querySelector('[data-n3-section="engineering-record"]');},null,{timeout:60000});}
async function download(name,locator){await reveal(locator);const [d]=await Promise.all([page.waitForEvent('download',{timeout:60000}),locator.click()]);const p=path.join(evidence,name);await d.saveAs(p);effort.downloads++;return p;}
async function result(name){await waitResult();const panel=page.locator('details[data-n3-section="engineering-record"]');return JSON.parse(await readFile(await download(name+'.json',panel.locator('[data-engineering-export="json"]'))));}
function checkBase(r,Px,Pz){assert.equal(r.workspace,'NETWORK_3D');assert.equal(r.signConvention.frameReaction,'SUPPORT_ON_PIPE');assert.equal(r.signConvention.exportedWrench,'PIPE_ON_SUPPORT_OR_EQUIPMENT');
 const n=r.result.results.nodeResults,A=Math.PI*5*95,I=Math.PI/64*(100**4-90**4),E=200000,L=2000;
 const rx=r.outputs.reactions.find(v=>v.nodeId==='N1');assert.ok(rx);
 near('base raw Rx',n.N1.reaction[0],-Px);near('base raw Rz',n.N1.reaction[2],-Pz);near('base pipe-on-support Fx',rx.forceN[0],Px);near('base pipe-on-support Fz',rx.forceN[2],Pz);near('base pipe-on-support My',rx.momentNmm[1],-L*Pz);
 near('base tip Ux',n.N2.displacement[0],Px*L/(E*A));near('base tip Uz',n.N2.displacement[2],Pz*L**3/(3*E*I));
}
try{
 await page.goto(base,{waitUntil:'domcontentloaded'});await enableAdvancedWorkspace(page);await selectBrowserModule(page,'3D Stress & Network');
 await edit('#n3d-source','editableRoute',true);await $('[data-route-add-node]').waitFor();
 assert.equal(await page.locator('[data-route-node]').count(),0);assert.equal(await page.locator('[data-n3-section="engineering-record"]').count(),0);
 await click('[data-route-new-blank]');await $('[data-network-no-result]').waitFor();await shot('tab5-blank');
 await click('[data-route-add-node]');await page.waitForFunction(()=>document.querySelectorAll('[data-route-node]').length===1);
 await click('[data-route-add-node]');await page.waitForFunction(()=>document.querySelectorAll('[data-route-node]').length===2);
 assert.equal(await page.locator('[data-route-node]').count(),2);
 for(const id of ['N1','N2'])for(const k of ['x','y','z'])await edit(node(id,k),id==='N2'&&k==='x'?2000:0);
 await edit(node('N1','restraint'),'ANCHOR',true);await click('[data-route-add-member]');
 for(const [k,v] of [['startNodeId','N1'],['endNodeId','N2']])await edit(member('M1',k),v,true);
 await edit(member('M1','diameter'),100);await edit(member('M1','thickness'),5);await edit(member('M1','material'),'Carbon Steel');
 await edit('#n3d-solver','spatial-frame-3d',true);
 for(const [k,v] of [['modulusMPa',200000],['thermalStrain',0],['poisson',.3],['densityKgM3',7850],['fluidDensityKgM3',0],['insulationMm',0],['insulationDensityKgM3',0]])await edit(frame(k),v);
 for(let i=0;i<3;i++)await edit('[data-n3-accel="'+i+'"]',0);
 await edit('[data-n3-boundary-node]','N2',true);await edit('[data-n3-boundary-case]','BASE',true);
 await edit(boundary('x'),1000);await edit(boundary('z'),0);
 const axial=await result('tab5-axial');assert.equal(axial.geometry.nodes.length,2);assert.equal(axial.geometry.segments.length,1);checkBase(axial,1000,0);near('nominal axial MPa',axial.outputs.stationCases.BASE.members[0].sections[0].nominalEquivalentStressMPa,1000/(Math.PI*5*95));
 await shot('tab5-axial');
 await edit(boundary('x'),0);await edit(boundary('z'),-1000);
 const bending=await result('tab5-bending');checkBase(bending,0,-1000);
 const I=Math.PI/64*(100**4-90**4),station=bending.outputs.stationCases.BASE.members.find(m=>m.id==='M1').sections.find(s=>s.positionMm===0);
 near('nominal root bending MPa',station.nominalEquivalentStressMPa,1000*2000/(I/50));await shot('tab5-bending');
 // Missing/degenerate topology must never expose an old result record.
 await edit(member('M1','endNodeId'),'N1',true);await page.waitForFunction(()=>document.querySelector('[data-n3-section="route-editor"]')?.textContent.includes('select two different endpoints')&&!document.querySelector('[data-n3-section="engineering-record"]'));
 assert.match(await $('[data-network-no-result]').innerText(),/no analysis run/);await shot('tab5-invalid-endpoints');await edit(member('M1','endNodeId'),'N2',true);await waitResult();
 // Two authored cases, no inferred code qualification; case-specific loads replace matching BASE DOFs.
 await edit('#n3d-solver','piping-load-cases',true);
 for(const i of [0,1]){await edit(caseField(i,'az'),0);const ch=$(caseField(i,'thermalEnabled'));await reveal(ch);if(await ch.isChecked()){let old=await ch.elementHandle();await ch.uncheck();effort.clicks++;await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();}}
 await edit('[data-n3-boundary-node]','N2',true);await edit('[data-n3-boundary-case]','SUS',true);await $('[data-named-case-authority]').waitFor();assert.match(await $('[data-named-case-authority]').innerText(),/standalone BASE analysis/);await edit(boundary('z'),500);
 const cases=await result('tab5-named-cases');assert.equal(cases.result.results.cases.OPE.id,'OPE');assert.equal(cases.result.results.cases.SUS.id,'SUS');
 for(const [id,Pz] of [['OPE',-1000],['SUS',500]]){const r=cases.outputs.reactions.find(v=>v.nodeId==='N1'&&v.caseId===id);assert.ok(r);near(id+' pipe-on-support Fz',r.forceN[2],Pz);near(id+' pipe-on-support My',r.momentNmm[1],-2000*Pz);const f=cases.result.results.cases[id].frame.results.nodeResults;near(id+' support-on-pipe Rz',f.N1.reaction[2],-Pz);near(id+' tip Uz',f.N2.displacement[2],Pz*2000**3/(3*200000*I));}
 await edit('[data-display-case]','SUS',true);const selected=await result('tab5-selected-sus');assert.equal(selected.selectedCaseId,'SUS');assert.deepEqual(selected.outputs.reactions,cases.outputs.reactions);
 await edit('[data-static-field="nodeId"]','N1',true);await click('[data-static-add]');await edit('[data-static-term="0"] [data-static-term-field="caseId"]','OPE',true);await click('[data-static-add]');await edit('[data-static-term="1"] [data-static-term-field="caseId"]','SUS',true);
 const combination=await $('details[data-n3-section="static-loads"]').innerText();assert.match(combination,/Pipe-on-support force N: 0\.000 \/ 0\.000 \/ -500\.000 · Moment Nm: 0\.000 \/ 1000\.000 \/ 0\.000/);records.push({label:'OPE + SUS signed wrench',forceZ:-500,momentYNm:1000,actualText:combination.match(/Pipe-on-support force N:[^\n]+/)[0]});
 await shot('tab5-combination');
 // Same exact named cases through the worker and foreground paths.
 await edit(await revealNetworkSourceControl(page,'#n3d-execution'),'worker',true);
 await page.waitForFunction(()=>{let h=document.querySelector('[data-static-execution]');return h?.dataset.staticExecution==='worker'&&h.dataset.staticPending==='false';},null,{timeout:60000});
 const worker=await result('tab5-worker');assert.deepEqual(worker.outputs.reactions,selected.outputs.reactions);
 await edit(await revealNetworkSourceControl(page,'#n3d-execution'),'foreground',true);
 await waitResult();
 // A one-element cantilever modal check against the Euler-Bernoulli first bending frequency.
 await edit('#n3d-solver','modal-frame-3d',true);await waitResult();
 const modal=await result('tab5-modal');const modeValues=modal.result.results.modal?.modes??[];assert.ok(modeValues.length>=2);
 const expectedF=(1.8751040687**2/(2*Math.PI))*Math.sqrt(200e9*(I*1e-12)/(7850*(Math.PI*5*95)*1e-6*2**4));
 near('first bending modal Hz (single element)',modeValues[0].frequencyHz,expectedF,.05);near('orthogonal first bending modal Hz (single element)',modeValues[1].frequencyHz,expectedF,.05);
 await edit('#n3d-solver','piping-load-cases',true);await waitResult();await edit('[data-display-case]','SUS',true);
 // Save/reopen actual portable model before the explicit destructive reset.
 await click('[data-portable-capture]');await $('[data-portable-save]').waitFor({state:'attached'});
 const project=await download('tab5-engineering-project.json',$('[data-portable-save]'));
 await page.locator('[data-portable-file]').setInputFiles(project);effort.filesOpened++;
 await page.waitForFunction(()=>document.querySelector('[data-topology-class]')||document.querySelector('[data-route-node="N2"]'),null,{timeout:60000});
 const restored=await result('tab5-reopened');assert.deepEqual(restored.outputs.reactions,selected.outputs.reactions);
 // Confirm cancel and accept for new blank route, then recover exact saved project.
 page.once('dialog',async d=>{effort.dialogs++;await d.dismiss();});await click('[data-route-new-blank]');assert.equal(await page.locator('[data-route-node]').count(),2);
 page.once('dialog',async d=>{effort.dialogs++;await d.accept();});await click('[data-route-new-blank]');await page.waitForFunction(()=>!document.querySelector('[data-route-node]')&&!document.querySelector('[data-n3-section="engineering-record"]'));assert.match(await $('[data-network-no-result]').innerText(),/no analysis run/);await shot('tab5-reset-blank');await page.locator('[data-portable-file]').setInputFiles(project);effort.filesOpened++;
 await waitResult();const recovered=await result('tab5-recovered');assert.deepEqual(recovered.outputs.reactions,selected.outputs.reactions);
 await page.setViewportSize({width:412,height:915});if(await page.locator('[data-network-source-more]').isVisible()&&!await page.locator('#n3d-execution').isVisible())await click('[data-network-source-more]');
 await page.locator('#n3d-execution').waitFor({state:'visible'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await shot('tab5-mobile');
 assert.deepEqual(errors,[]);console.log('TAB5_ACTUAL '+JSON.stringify({status:'PASS',records,effort,errors}));
}finally{await writeFile(path.join(evidence,'tab5-receipts.json'),JSON.stringify({records,effort,errors},null,2));await browser.close();server.close();}
