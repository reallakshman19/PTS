import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {startStaticServer} from './browserHarness.mjs';
import {parseIsoUxmlGraph,fromIsoUxmlXml,serializeIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';
const baseline=process.env.PTS_SHOE_BASELINE==='1';
const lift=process.env.ISO_CONTACT_CASE==='lift',budget=process.env.ISO_CONTACT_CASE==='budget',out=process.env.ISO_STAGE_EVIDENCE||path.join(tmpdir(),'iso-shoe-reversal');const local=process.env.ISO_STAGE_URL?null:await startStaticServer(path.resolve(process.env.PIPESPEC_SITE_ROOT||'_site'));const url=process.env.ISO_STAGE_URL||'http://127.0.0.1:'+local.port+'/pipetools/index.html';await mkdir(out,{recursive:true});
const b=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});const p=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true}),errors=[],failed=[];
p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',e.message);});p.on('response',r=>{if(r.status()>=400&&r.url().includes('/iso-draw-runtime/'))failed.push([r.status(),r.url()]);});
async function openFullIso(page){await page.goto(url);if(process.env.ISO_FULL_EDITION==='1')assert.match(await page.title(),/Simplified Analysis/);else await page.locator('[data-module="3D Iso Draw"]').click();await page.locator('#iso3d-svg').waitFor();}
const l=s=>p.locator(s).first(),fill=async(k,v)=>l('[data-proc="'+k+'"]').fill(String(v));
async function save(selector,name){const d=p.waitForEvent('download');await l(selector).click();await (await d).saveAs(out+'/'+name);return JSON.parse(await readFile(out+'/'+name,'utf8'));}
try{
 await openFullIso(p);await l('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await l('[data-iso-mode="DRAW"]').click();await l('[data-iso-route-direction]').selectOption(lift?'+Z':'+X');await l('[data-iso-range-len]').fill('2000');await l('[data-iso-add-leg]').click();
 await l('[data-iso-open="spec"]').click();await l('[data-iso-spec-od]').fill('114.3');await l('[data-iso-spec-wt]').fill('6');await l('[data-iso-apply-manual-spec]').click();
 await l('[data-iso-open="process"]').click();await l('[data-iso-proc-sec="pt"]').click();
 for(const [k,v] of Object.entries({tOperate:170,tInstall:70,internalMPa:0,coldAllowableMPa:137.9,hotAllowableMPa:137.9,caseAllowableSource:'Conditional contact arithmetic control'}))await fill(k,v);
 await l('[data-iso-proc-sec="fluid"]').click();for(const k of ['fluidDensityKgM3','insulationMm','insulationDensityKgM3','externalMPa'])await fill(k,0);
 await l('[data-iso-proc-sec="wall"]').click();await fill('allowableMPa',137.9);await l('[data-proc="material"]').selectOption({label:'Carbon Steel'});await l('[data-iso-apply-process]').click();
 await l('[data-iso-open="support"]').click();await l('[data-iso-sup-node]').selectOption('N1');await l('[data-iso-support-preset="ANCHOR"]').click();await l('[data-iso-sup-node]').selectOption('N2');if(!lift)await p.getByText('Combined and specialty supports',{exact:true}).click();await l('[data-iso-support-preset="'+(lift?'REST':'FRICTION_SHOE')+'"]').click();
 if(lift){await l('[data-iso-gap-value$="-neg"]').fill('0');await l('[data-iso-apply-gaps]').click();}else{await l('[data-sup="gapMm"]').fill('0');await l('[data-sup="frictionCoefficient"]').fill('0.2');}await l('[data-sup="normalStiffnessNPerMm"]').fill('1000');await l('[data-iso-save-support]').click();
 await l('[data-engineering-table]').click();const e=p.getByRole('dialog',{name:'Engineering Table'});await e.waitFor();
 if(await e.getByRole('button',{name:'Enter Edit',exact:true}).isVisible())await e.getByRole('button',{name:'Enter Edit',exact:true}).click();
 async function add(k,v){const found=e.locator('[aria-label="'+k+'"]');if(await found.count()){if(typeof v==='boolean')await found.selectOption(String(v));else await found.fill(String(v));return;}await e.getByRole('combobox',{name:'Field to add'}).selectOption(k);if(typeof v==='boolean')await e.getByRole('combobox',{name:'New switch value'}).selectOption(String(v));else await e.locator('[aria-label="New field value"]').fill(String(v));await e.getByRole('button',{name:'Set field',exact:true}).click();}
 await e.getByRole('button',{name:/^Members · /}).click();await e.getByRole('cell',{name:'S1',exact:true}).first().click();
 for(const [k,v] of [['meta.modulusMPa',200000],['meta.poisson',.3],['meta.densityKgM3',7850],['meta.explicitModulusOverride',true],['meta.thermalStrain',.001],['meta.explicitStrainOverride',true]])await add(k,v);
 await e.getByRole('button',{name:'Stage row',exact:true}).click();
 if(!lift){await e.getByRole('button',{name:/^Supports · /}).click();await e.getByRole('cell',{name:'N2',exact:true}).first().click();await add('tangentialStiffnessNPerMm',1000);await e.getByRole('button',{name:'Stage row',exact:true}).click();}
 await e.getByRole('button',{name:'Apply changes',exact:true}).click();await p.locator('.iso-banner').filter({hasText:'Engineering inputs updated.'}).first().waitFor();
 const model=await save('[data-iso-action="save-project"]','contact-model.json'),contacts=model.doc.nodes.find(n=>n.id==='N2').meta.contacts;console.log('contact',JSON.stringify(contacts));assert.equal(contacts.length,1);assert.equal(contacts[0].sign,baseline?-1:1);assert.equal(contacts[0].normalStiffnessNPerMm,1000);assert.equal(contacts[0].frictionCoefficient,lift?0:.2);if(!lift)assert.equal(contacts[0].tangentialStiffnessNPerMm,1000);
 if(!baseline&&!lift&&!budget){
  const d=p.waitForEvent('download');await l('[data-iso-action="export-uxml"]').click();await (await d).saveAs(out+'/positive-shoe.uxml');
  const xml=await readFile(out+'/positive-shoe.uxml','utf8'),g=parseIsoUxmlGraph(xml),row=g.supports.find(x=>x.restraint?.kind==='FRICTION_SHOE');
  assert.equal(row.restraint.direction,'Z');assert.equal(row.restraint.tangentialStiffnessNPerMm,1000);
  assert.equal(fromIsoUxmlXml(xml).nodes.find(x=>x.meta?.contacts?.length).meta.contacts[0].tangentialStiffnessNPerMm,1000);
  const conflict=structuredClone(g);delete conflict.header.axes;
  const shoe=conflict.supports.find(x=>x.restraint?.kind==='FRICTION_SHOE');
  conflict.components.find(c=>c.id===shoe.componentId).rawAttributes['PIPETOOLS-SUPPORT-PRESET']='FRICTION_SHOE';
  shoe.restraint.direction='Z-';const file=out+'/no-axes-conflict.uxml';await writeFile(file,serializeIsoUxmlGraph(conflict));
  const review=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true});review.on('pageerror',err=>errors.push(err.message));
  await openFullIso(review);
  const choice=review.waitForEvent('filechooser');await review.locator('[data-iso-action="import-uxml"]').first().click();await (await choice).setFiles(file);
  await review.locator('.iso-banner').filter({hasText:'Imported UXML'}).waitFor();
  await review.locator('[data-iso-open="solver"]').click();const hold=review.locator('.iso-warn-box').filter({hasText:'issues block solving'}).first();await hold.locator('summary').click();
  await hold.getByText(/Conflicting editor support marker and UXML restraint/).waitFor();assert.equal(await review.locator('[data-iso-run-solve]').isDisabled(),true);
  await review.screenshot({path:out+'/no-axes-conflict-held.png'});await review.close();
 }
 const member=model.doc.segments[0].meta;assert.deepEqual([member.modulusMPa,member.poisson,member.densityKgM3,member.explicitModulusOverride,member.thermalStrain,member.explicitStrainOverride],[200000,.3,7850,true,.001,true]);
 await l('[data-iso-open="solver"]').click();await l('[data-analysis-mode="spatial-frame-3d"]').click();await l('[data-spatial-path]').selectOption('CYCLE');
 if(budget){await l('[data-iso-contact-settings] summary').click();await l('[name="contactMaxIterations"]').fill('1');await p.getByRole('button',{name:'Apply solver settings'}).click();await l('[data-iso-contact-config] output').filter({hasText:'Settings applied'}).waitFor();}
 assert.equal(await l('[data-iso-run-solve]').isEnabled(),true);
 await l('[data-iso-run-solve]').click();await p.locator('[data-iso-cancel-solve]').waitFor({state:'detached',timeout:60000});await p.locator('.iso-result-summary [role="status"]').filter({hasText:'Current'}).waitFor();
 if(budget){
  const summary=await l('.iso-result-summary').innerText(),panel=await l('[data-iso-solver-panel]').innerText();
  assert.match(summary,/OPE · Contact convergence failed/);assert.match(summary,/1 of 1 iterations/);assert.match(summary,/Last converged step/);assert.match(panel,/COOL · Unavailable/);assert.match(panel,/REVERSE · Unavailable/);assert.match(panel,/REHEAT · Unavailable/);
  const modal=p.getByRole('dialog').filter({hasText:'Contact convergence failed'});await modal.waitFor();assert.match(await modal.innerText(),/Last accepted/);await p.screenshot({path:out+'/budget-dialog.png'});await modal.getByRole('button',{name:'Close',exact:true}).click();
  const r=await save('[data-iso-export-results]','budget-results.json');assert.equal(r.raw.solverId,'contact-history');assert.equal(r.raw.raw.status,'PARTIAL');assert.ok(r.raw.raw.results.lastConvergedStep);assert.ok(r.raw.raw.results.steps.some(s=>s.status==='PARTIAL'));assert.equal(r.cases.OPE.status,'UNAVAILABLE');
  await writeFile(out+'/budget-ui.json',JSON.stringify({summary,panel,rawStatus:r.raw.raw.status,last:r.raw.raw.results.lastConvergedStep,caseStatuses:Object.fromEntries(Object.entries(r.cases).map(([k,v])=>[k,v.status])),downloaded:true},null,2));
 }else{
 const r=await save('[data-iso-export-results]','contact-results.json');assert.equal(r.raw.solverId,'contact-history');assert.equal(r.status,'DONE');assert.equal(r.result.status,'CALCULATED');
 const D=114.3,t=6,L=2000,k=1000,kt=1000,mu=.2,E=200000,A=Math.PI*(D**2-(D-2*t)**2)/4,I=Math.PI*(D**4-(D-2*t)**4)/64,W=A*L*1e-9*7850*9.80665,K=E*A/L,df=W*L**3/(8*E*I),R=k*df/(1+k*L**3/(3*E*I));
 const steps=r.raw.raw.results.steps,checks=[],modes=new Set(),frictionSigns=new Set();
 if(baseline){assert.ok(steps.length>=5);const rows=steps.map(s=>{const f=s.frame.results,c=f.contact.records[0];return {step:s.id,mode:c.mode,normal:c.normalReactionN,expectedNormal:(f.caseMechanicalFactor??1)*R,friction:c.frictionGlobalN};});assert.ok(rows.every(x=>x.mode==='OPEN'&&x.normal===0));assert.ok(rows.some(x=>x.expectedNormal>90));await writeFile(out+'/baseline-defect.json',JSON.stringify({sha:'911c3109693507bf12b63373b51a63151cd3a92d',rows},null,2));await p.screenshot({path:out+'/baseline-false-open.png'});assert.deepEqual(errors,[]);console.log('Baseline reproduced',rows.length);}
 if(!baseline){assert.ok(steps.length>=5);let plastic=0,dissipation=0;
 for(const step of steps){
  const f=step.frame.results,root=f.nodeResults.N1,tip=f.nodeResults.N2,c=f.contact.records[0],m=f.caseMechanicalFactor??1,T=f.caseThermalFactor??0,d0=.001*L*T;
  console.log('step',step.id,'m/t',m,T,'mode',c.mode,'N',c.normalReactionN,'f',c.frictionGlobalN,'u',tip.displacement,'p',c.plasticReferenceMm,'work',step.incrementDissipationNmm);
  assert.equal(step.frame.status,'CALCULATED');assert.equal(f.contactConverged,true);modes.add(c.mode);
  let values;
  if(lift){
   const free=d0-m*W/(2*K),normal=Math.max(0,-k*free/(1+k/K)),u=free+normal/K;
   values=[['normal N',c.normalReactionN,normal],['tip Uz mm',tip.displacement[2],u],['root Fz N',root.reaction[2],m*W-normal],['normal energy',c.normalSpringEnergyNmm,.5*normal**2/k]];
  }else{
   const normal=m*R,lim=mu*normal,trial=-kt*(d0-plastic)/(1+kt/K),friction=Math.max(-lim,Math.min(lim,trial)),u=d0+friction/K,nextPlastic=u+friction/kt,deltaP=nextPlastic-plastic,expectedWork=Math.abs(friction*deltaP);
   dissipation+=expectedWork;plastic=nextPlastic;if(Math.abs(friction)>1e-8)frictionSigns.add(Math.sign(friction));
   values=[['normal N',c.normalReactionN,normal],['friction Fx N',c.frictionGlobalN[0],friction],['tip Ux mm',tip.displacement[0],u],['root Fx N',root.reaction[0],-friction],['tip Uz mm',tip.displacement[2],-normal/k],['plastic reference X',c.plasticReferenceMm[0],plastic],['tangential spring energy',c.tangentialSpringEnergyNmm,.5*friction**2/kt],['increment work',step.incrementDissipationNmm,expectedWork]];
  }
  for(const [quantity,actual,expected] of values){const absError=Math.abs(actual-expected),errorPct=expected===0?null:100*absError/Math.abs(expected);assert.ok(Number.isFinite(actual)&&absError<=Math.max(1e-6,Math.abs(expected)*.001),step.id+' '+quantity+': '+actual+' != '+expected);checks.push({step:step.id,quantity,actual,expected,absError,errorPct});}
 }
 if(lift){assert.ok(modes.has('OPEN')&&(modes.has('NORMAL')||modes.has('STICK')));}else{assert.ok(modes.has('SLIP')&&frictionSigns.has(-1)&&frictionSigns.has(1));assert.ok(dissipation>0);}
 await writeFile(out+'/contact-reversal-receipt.json',JSON.stringify({status:r.result.status,case:lift?'vertical lift-off and recontact':'horizontal thermal Coulomb spring-slider reversal',steps:steps.length,modes:[...modes],frictionSigns:[...frictionSigns],dissipation,checks},null,2));console.log('steps',steps.length,'quantities',checks.length);}
 }
 if(!baseline&&!lift&&!budget){
   const old=process.env.PTS_SHOE_LEGACY_MODEL?JSON.parse(await readFile(process.env.PTS_SHOE_LEGACY_MODEL,'utf8')):structuredClone(model);old.doc.nodes.find(n=>n.id==='N2').meta.contacts[0].sign=-1;
   const oldFile=out+'/legacy-shoe.json';await writeFile(oldFile,JSON.stringify(old));
   const fresh=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true});fresh.on('pageerror',err=>errors.push(err.message));await openFullIso(fresh);
   const chooser=fresh.waitForEvent('filechooser');await fresh.locator('[data-iso-action="import-uxml"]').first().click();await (await chooser).setFiles(oldFile);
   await fresh.locator('.iso-banner').filter({hasText:'Opened legacy-shoe.json'}).waitFor();await fresh.locator('[data-iso-open="solver"]').click();
   const blocker=fresh.locator('.iso-warn-box').filter({hasText:'issues block solving'}).first();await blocker.locator('summary').click();await blocker.getByText(/Friction shoe at N2 faces above the pipe/).waitFor();
   assert.equal(await fresh.locator('[data-iso-run-solve]').isDisabled(),true);
   const dl=fresh.waitForEvent('download');await fresh.locator('[data-iso-action="save-project"]').first().click();await (await dl).saveAs(out+'/legacy-shoe-held.json');const held=JSON.parse(await readFile(out+'/legacy-shoe-held.json','utf8'));assert.equal(held.doc.nodes.find(n=>n.id==='N2').meta.contacts[0].sign,-1);

   await fresh.screenshot({path:out+'/legacy-shoe-held.png'});
   // A legacy named inverse or legitimate custom top contact must never be emitted as a +Z WT01 shoe.
   const exportAndReopen=async(page,label,named)=>{
    const pending=page.waitForEvent('download');await page.locator('[data-iso-action="export-uxml"]').first().click();
    const file=out+'/'+label+'.uxml';await (await pending).saveAs(file);
    const xml=await readFile(file,'utf8'),g=parseIsoUxmlGraph(xml);
    assert.equal(g.adapter.kind,'ISO3D_ROUNDTRIP_ADAPTER');
    assert.match(await page.locator('.iso-banner').filter({hasText:'Signed bearing and contact stiffness'}).first().innerText(),/native Iso Draw review project/);
    const reopened=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true});reopened.on('pageerror',err=>errors.push(err.message));
    await openFullIso(reopened);
    const chooser=reopened.waitForEvent('filechooser');await reopened.locator('[data-iso-action="import-uxml"]').first().click();await (await chooser).setFiles(file);
    await reopened.locator('.iso-banner').filter({hasText:'Imported UXML (2 nodes, 1 seg)'}).waitFor();
    const downloaded=reopened.waitForEvent('download');await reopened.locator('[data-iso-action="save-project"]').first().click();await (await downloaded).saveAs(out+'/'+label+'-reopened.json');
    const saved=JSON.parse(await readFile(out+'/'+label+'-reopened.json','utf8')),n=saved.doc.nodes.find(n=>n.id==='N2'),c=n.meta.contacts[0];
    assert.deepEqual([c.sign,c.tangentialStiffnessNPerMm],[-1,1000]);assert.equal(n.meta.isoSupport?.preset==='FRICTION_SHOE',named);
    if(named){await reopened.locator('[data-iso-open="solver"]').click();const block=reopened.locator('.iso-warn-box').filter({hasText:'issues block solving'}).first();await block.locator('summary').click();await block.getByText(/Friction shoe at N2 faces above the pipe/).waitFor();assert.equal(await reopened.locator('[data-iso-run-solve]').isDisabled(),true);}
    await reopened.close();return {label,named,sign:c.sign,kt:c.tangentialStiffnessNPerMm,native:true};
   };
   const legacyReceipt=await exportAndReopen(fresh,'legacy-native',true);
   const custom=structuredClone(old);delete custom.doc.nodes.find(n=>n.id==='N2').meta.isoSupport;
   const customFile=out+'/custom-top.json';await writeFile(customFile,JSON.stringify(custom));
   const customPage=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true});customPage.on('pageerror',err=>errors.push(err.message));
   await openFullIso(customPage);
   const customChooser=customPage.waitForEvent('filechooser');await customPage.locator('[data-iso-action="import-uxml"]').first().click();await (await customChooser).setFiles(customFile);
   await customPage.locator('.iso-banner').filter({hasText:'Opened custom-top.json'}).waitFor();
   const customReceipt=await exportAndReopen(customPage,'custom-native',false);await customPage.close();
   await writeFile(out+'/signed-uxml-receipt.json',JSON.stringify({positive:{sign:1,kt:1000},legacyReceipt,customReceipt},null,2));
   const fl=sel=>fresh.locator(sel).first();
   await fl('[data-iso-strip] [data-iso-toggle-edit-mode]').click();
   await fl('[data-iso-open="support"]').click();
   await fl('[data-iso-sup-node]').selectOption('N2');
   for (const [key,val] of [['gapMm',0],['frictionCoefficient',.2],['normalStiffnessNPerMm',1000]])assert.equal(Number(await fl('[data-sup="'+key+'"]').inputValue()),val);
   // The immutable released recipient repairs the named shoe on explicit Save.
   // The model-only edition has its own signed editor; test its selector there.
   if(process.env.ISO_FULL_EDITION==='1'){
    assert.equal(await fl('[data-sup="reactionSign"]').count(),0,'Pinned released editor has no explicit sign selector.');
   }else{
    assert.equal(await fl('[data-sup="reactionSign"]').inputValue(),'-1');
    await fl('[data-sup="reactionSign"]').selectOption('1');
   }
   await fl('[data-iso-save-support]').click();
   const repairedDl=fresh.waitForEvent('download');await fl('[data-iso-action="save-project"]').click();await (await repairedDl).saveAs(out+'/legacy-user-repaired.json');
   const repaired=JSON.parse(await readFile(out+'/legacy-user-repaired.json','utf8')).doc.nodes.find(n=>n.id==='N2').meta.contacts[0];
   assert.deepEqual([repaired.sign,repaired.gapMm,repaired.frictionCoefficient,repaired.normalStiffnessNPerMm,repaired.tangentialStiffnessNPerMm],[1,0,.2,1000,1000]);
   await fl('[data-iso-open="solver"]').click();await fl('[data-analysis-mode="spatial-frame-3d"]').click();await fl('[data-spatial-path]').selectOption('CYCLE');assert.equal(await fl('[data-iso-run-solve]').isEnabled(),true);await fl('[data-iso-run-solve]').click();await fresh.locator('[data-iso-cancel-solve]').waitFor({state:'detached',timeout:60000});await fresh.locator('.iso-result-summary [role="status"]').filter({hasText:'Current'}).waitFor();
   const resultDl=fresh.waitForEvent('download');await fl('[data-iso-export-results]').click();await (await resultDl).saveAs(out+'/legacy-fresh-result.json');
   const result=JSON.parse(await readFile(out+'/legacy-fresh-result.json','utf8'));const newResult=JSON.parse(await readFile(out+'/contact-results.json','utf8'));
   assert.equal(result.raw.raw.status,newResult.raw.raw.status);
   const rows=x=>x.raw.raw.results.steps.map(s=>[s.id,s.frame.results.contact.records[0].normalReactionN,s.frame.results.contact.records[0].frictionGlobalN,s.frame.results.nodeResults.N2.displacement]);
   assert.deepEqual(rows(result),rows(newResult));await fresh.screenshot({path:out+'/legacy-fresh-result.png'});
   await writeFile(out+'/legacy-repair-receipt.json',JSON.stringify({oldPreserved:true,userSaved:true,contact:repaired,steps:rows(result).length,identicalToFreshAuthored:true},null,2));

 }
 await p.screenshot({path:out+'/contact-solve.png'});assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
}catch(e){await p.screenshot({path:out+'/contact-failure.png'});throw e;}finally{await b.close();if(local)await new Promise(resolve=>local.server.close(resolve));}
