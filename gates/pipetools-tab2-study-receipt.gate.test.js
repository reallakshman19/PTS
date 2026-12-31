import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {batchRunPlan,runCoverage,runContentDigests} from '../pipetools/js/pipeSpan/studyReceipt.js';
import {runStudyTasks} from '../pipetools/js/pipeSpan/studyTasks.js';
import {supportDisplayId,supportDofLabel,supportDisplayLabel} from '../pipetools/js/pipeSpan/supportDisplay.js';
import {gravityCaseLabel,GRAVITY_SCOPE} from '../pipetools/js/pipeSpan/caseDisplay.js';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
const input={nps:8,schedule:'Sch 40',geometrySource:'LEGACY',continuousSpansCsv:'5',overhangM:0,service:'WATER',insulation:'BARE'};
test('batch plan and omitted identities retained after cancellation, even before a result',()=>{
 const plan=batchRunPlan('1.5,40,WATER\n\n6,40,WATER\n8,40,WATER'),results=[{index:0,status:'CALCULATED'}];
 const r=runCoverage({kind:'BATCH',plan,results,terminal:'CANCELLED'});
 assert.equal(r.runStatus,'CANCELLED');assert.equal(r.complete,false);assert.equal(r.requestedCount,3);assert.equal(r.processedCount,1);assert.deepEqual(r.omittedIds,[1,2]);
 assert.deepEqual(runCoverage({kind:'BATCH',plan,results:[],terminal:'CANCELLED'}).omittedIds,[0,1,2]);
});
test('a duplicate result or missing plan cannot become complete',()=>{
 const plan={total:2,ids:['EXISTING','ALT-1']};
 assert.equal(runCoverage({kind:'DESIGN',plan,results:[{id:'EXISTING'},{id:'EXISTING'}]}).runStatus,'PARTIAL');
 assert.equal(runCoverage({kind:'DESIGN',plan:null,results:[]}).runStatus,'PARTIAL');
 assert.equal(runCoverage({kind:'DESIGN',plan,results:[{id:'EXISTING'},{id:'ALT-1'}]}).runStatus,'COMPLETE');
 assert.equal(runCoverage({kind:'DESIGN',plan,results:[{id:'EXISTING'}],terminal:'FAILED',error:'test'}).error,'test');
});
test('enumerated run plan precedes real batch rows and includes all requested indices',()=>{
 const task={kind:'BATCH',input,assets:{},source:'LEGACY',rows:'8,40,WATER\n1.5,40,WATER\n0x8,40,WATER'};
 let plan;const results=[...runStudyTasks(task,p=>{plan=p;})].map(x=>x.result);
 assert.deepEqual(plan,{total:3,ids:[0,1,2]});assert.equal(results.length,3);
 assert.equal(runCoverage({kind:'BATCH',plan,results}).complete,true);assert.equal(results[2].status,'UNDEFINED');
});
test('digests identify exactly the exported serialized input, settings and sources',async()=>{
 const v={input,settings:{rows:'8,40,WATER'},assets:{pipeRows:[]}},d=await runContentDigests(v);
 for(const [k,n] of [['input','input'],['settings','settings'],['sources','assets']])assert.equal(d[k],createHash('sha256').update(JSON.stringify(v[n])).digest('hex'));
});
test('legacy anchor is a stable ID, not a false restraint label; report gravity only',()=>{
 const a=analyzeSpan(input,{}),p=createSpanProject(input,{}),r=spanReportData(p,a);
 const s=r.supports[0];assert.equal(s.siteId,'S1 (Anchor)');assert.equal(s.displayId,'S1');assert.match(supportDisplayLabel(s),/Two-way vertical/);assert.match(supportDofLabel(s),/Rotation free.*Axial free/);
 assert.equal(s.reactionN,a.supports[0].reactionN);assert.equal(supportDisplayId(s.siteId),'S1');
 assert.match(gravityCaseLabel('HYDROTEST'),/weight only/);assert.equal(r.gravityScope,GRAVITY_SCOPE);
 assert.match(spanCsv(r),/Gravity scope/);assert.match(spanCsv(r),/Declared DOFs/);assert.match(spanHtmlReport(r,a),/not pressure\/hoop stress/);
});
