import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildReportReceipt,reportCoverage} from '../pipetools/js/reports/reportScope.js';
const report={schema:'pipetools-active-project-validation/v1',runId:3,runAt:'2026-12-31T00:00:00Z',scope:'SELECTED',counts:{PASS:1,WARNING:1},workspaces:[{workspace:'PIPE_RACK',sourceId:'L1',revision:7,caseId:'BASE',methodId:'frame',status:'WARNING',rows:[{id:'R',title:'Reference',status:'WARNING',details:['Missing source'],values:{large:Array(10000).fill(1)}}],inputs:{geometry:{nodes:[{id:'A'}]}}}]};
test('RP-01: coverage labels actual assessed scope, not unrelated workspaces or global PASS',()=>{
 const rows=reportCoverage(report);
 assert.equal(rows.length,7);
 assert.equal(rows.find(x=>x.id==='PIPE_SPAN').status,'NOT_RUN');
 assert.equal(rows.find(x=>x.id==='SECTION_DESIGNER').status,'WARNING');
 assert.equal(rows.find(x=>x.id==='SECTION_DESIGNER').revision,7);
 assert.equal(rows.find(x=>x.id==='ANALYSIS').status,'NOT_RUN');
 assert.equal(rows.find(x=>x.id==='SETTINGS').status,'NOT_APPLICABLE');
 assert.equal(reportCoverage(report,true).find(x=>x.id==='SECTION_DESIGNER').status,'STALE');
});
test('RP-02: summary and full receipt preserve scope, distinguish reference not run, and carry stale evidence',()=>{
 const missing=buildReportReceipt();
 assert.equal(missing.benchmarkStatus,'NOT_RUN');
 assert.equal(missing.projectStatus,'NOT_RUN');
 assert.equal(missing.benchmarkReport,null);
 assert.ok(missing.warnings.length>=2);
 const compact=buildReportReceipt({report,stale:true});
 const full=buildReportReceipt({report,stale:true,full:true});
 assert.equal(compact.projectStatus,'STALE');assert.equal(full.activeProjectStale,true);
 assert.equal(full.qualification,'ADVISORY_ONLY');
 assert.equal(full.activeProjectValidation,report);
 assert.ok(JSON.stringify(compact).length<JSON.stringify(full).length/8);
 assert.equal(compact.activeProjectValidation.workspaces[0].rows[0].status,'WARNING');
 assert.ok(!('values' in compact.activeProjectValidation.workspaces[0].rows[0]));
 assert.equal(full.currentInputsSeparateFromValidationSnapshot,true);
});

test('RP-03: historical receipt is identified at its own heading with timestamp',async()=>{
 const {renderProjectValidation}=await import('../pipetools/js/reports/projectValidationView.js');
 const r={...report,workspaces:[{...report.workspaces[0],reactions:{},sourceWarnings:[]}]};
 const old=renderProjectValidation(r,true),fresh=renderProjectValidation(r,false);
 assert.match(old,/Historical project receipt — STALE/);
 assert.match(old,/Run 3 · 2026-12-31T00:00:00Z/);
 assert.match(old,/data-project-validation-stale="true"/);
 assert.match(fresh,/Current engineering project — advisory findings/);
});
