import test from 'node:test';
import assert from 'node:assert/strict';
import {cloneDefaultSettings,sanitizeSettings,saveSettings,loadSettings,resetSettings} from '../pipetools/js/settings/settingsStore.js';
import {traceDetail,tracePlaceholder,projectResultReceipt,reportReceipt} from '../pipetools/js/common/formulaTracePolicy.js';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
const memory=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
test('Formula policy defaults masked, unknown preference fails closed and persists all three choices',()=>{
 const storage=memory();assert.equal(cloneDefaultSettings().formulaTraceMode,'masked');assert.equal(sanitizeSettings({formulaTraceMode:'bad'}).formulaTraceMode,'masked');
 for(const mode of ['masked','compact','full']){saveSettings({formulaTraceMode:mode},storage);assert.equal(loadSettings(storage).formulaTraceMode,mode);}
 resetSettings(storage);assert.equal(loadSettings(storage).formulaTraceMode,'masked');
});
test('Masked placeholders and compact DOM strings never embed equations or substituted values',()=>{
 const sentinel='PRIVATE_SENTINEL = 457843 * 2';
 assert.equal(traceDetail(sentinel,'masked'),tracePlaceholder());assert.doesNotMatch(traceDetail(sentinel,'masked'),/PRIVATE_SENTINEL|457843/);
 assert.equal(traceDetail(sentinel,'compact'),'');assert.match(traceDetail(sentinel,'full'),/PRIVATE_SENTINEL/);
 assert.match(traceDetail('<script>','full'),/&lt;script&gt;/);
});
test('Presentation receipt redacts trace-only data; solver result and source objects remain unchanged',()=>{
 const source=calculatePipeSpan(),raw={status:source.status,engineeringTrace:source.formulaTrace,formulaTrace: [{name:'screening',expression:'SECRET_FORMULA',values:{x:999},result:2}],result:source.engineering,project:{formulaTrace:[{formula:'PROJECT_ORIGINAL'}]},benchmarkReport:{formulaTrace:[{formula:'BENCHMARK_ORIGINAL'}]},pair:{audit:{formula:'SECRET_FORMULA',terms:{x:1},operands:[{x:2}],rules:{source:'source'},missing:[]}},modal:{frequencyHz:4,quadratic:{stiffness:1,mass:2}},codeReference:'AISC 360',warnings:['HOLD']};
 const before=JSON.stringify(raw);
 for(const mode of ['masked','compact']){
  const record=reportReceipt(raw,mode);const text=JSON.stringify(record);
  assert.doesNotMatch(text,/SECRET_FORMULA|π\/64|PROJECT_ORIGINAL|BENCHMARK_ORIGINAL/);
  assert.equal(record.formulaTraceVisibility,mode);assert.equal(record.engineeringTrace[0].result,source.formulaTrace[0].result);assert.deepEqual(record.result,raw.result);assert.deepEqual(record.warnings,['HOLD']);assert.equal(record.codeReference,raw.codeReference);
  assert.deepEqual(record.pair.audit.rules,raw.pair.audit.rules);assert.equal(record.modal.frequencyHz,4);assert.equal(record.modal.quadratic,undefined);
 }
 assert.strictEqual(projectResultReceipt(raw,'full'),raw);assert.equal(JSON.stringify(raw),before);
});

test('Only known FIT rows hide coefficients; physical quantities and unknown a/b fields survive',()=>{
 const fit={source:'CRF-4-1 FIT.xlsm · Flow Induced Turbulence · T2.2 workbook correlation',category:'FLEXIBLE',odMm:168.3,lof:9.5,fv:100,densityKgM3:1000,a:3,b:4,form:'POWER',refined:{a:5,b:6,form:'EXP',fv:200,lof:4}};
 const source={fit:{rows:[fit],governing:fit},unrelated:{a:7,b:8,form:'label'}};
 const out=projectResultReceipt(source,'masked');assert.equal(out.fit.rows[0].a,undefined);assert.equal(out.fit.governing.refined.b,undefined);assert.equal(out.fit.rows[0].fv,100);assert.equal(out.fit.rows[0].refined.lof,4);assert.equal(out.fit.rows[0].category,'FLEXIBLE');assert.deepEqual(out.unrelated,source.unrelated);assert.equal(fit.a,3);
});
