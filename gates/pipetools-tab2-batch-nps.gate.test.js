import test from 'node:test';
import assert from 'node:assert/strict';
import {npsPart,sameNpsValue} from '../pipetools/js/pipespecFilters.js';
import {parseBatchRows,assessBatchRow} from '../pipetools/js/pipeSpan/batchSizing.js';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
import {DEFAULT_PIPE_SPAN_INPUT} from '../pipetools/js/pipeSpan/catalog.js';

const representations=[['0.5',.5],['0.50',.5],['1/2',.5],['0+1/2',.5],['0 1/2',.5],['½',.5],
 ['1.5',1.5],['1.50',1.5],['1+1/2',1.5],['1 1/2',1.5],['1-1/2"',1.5],['1½″',1.5]];
const assets={pipeRows:[
 {id:'HALF',nps:'0+1/2',schedule:'40',odMm:21.3,wallMm:2.77},
 {id:'ONE-HALF',nps:'1+1/2',schedule:'40',odMm:48.3,wallMm:3.68}
]};
const base={...DEFAULT_PIPE_SPAN_INPUT,insulation:'BARE',service:'WATER',operatingDensitySource:'DECLARED'};
test('D04 twelve aliases share strict Tab 1 identity, exact DB dimensions, source and all case spacing',()=>{
 const rows=parseBatchRows(representations.map(([n])=>n+',40,WATER').join('\n'));
 rows.forEach((row,i)=>{
  const [raw,n]=representations[i];
  assert.equal(row.rawNps,raw);assert.equal(row.raw,raw+',40,WATER');assert.equal(row.nps,n);
  assert.ok(row.valid);assert.ok(sameNpsValue(raw,n));
  const result=assessBatchRow(base,assets,row,'DB');
  assert.equal(result.status,'CALCULATED');assert.equal(result.cases.length,3);
  for(const c of result.cases){
   const exp=calculatePipeSpan({...base,customRow:null,nps:n,schedule:'40',geometrySource:'DB',gravityCase:c.name,fitCases:{}},undefined,assets);
   assert.equal(c.odMm,n===.5?21.3:48.3);assert.equal(c.wallMm,n===.5?2.77:3.68);
   assert.equal(c.sourceId,n===.5?'HALF':'ONE-HALF');assert.equal(c.spacingM,exp.governingSpanM);
  }
 });
});
test('D04 negative token grammar: blank, hex, exponent, units, nonpositive and malformed sizes never solve',()=>{
 const bad=['','0x8','0b1000','8e0','-1','0','1/0','1+1/0','NaN','Infinity','8mm','2x1','1"2','1//2','0.0','1/2 extra'];
 const rows=parseBatchRows(bad.map(n=>n+',40,WATER').join('\n'));
 assert.equal(rows.length,bad.length);
 rows.forEach((row,i)=>{assert.equal(npsPart(bad[i]),null);assert.equal(row.nps,null);assert.equal(row.valid,false);const result=assessBatchRow(base,assets,row,'DB');assert.equal(result.status,'UNDEFINED');assert.deepEqual(result.cases,[]);});
});
test('D04 no near-NPS, wrong schedule or alternative-source substitution',()=>{
 for(const [raw,source] of [['0.5000001,40,WATER','DB'],['1.5000001,40,WATER','DB'],['0.5,80,WATER','DB'],['0.5,40,WATER','LEGACY'],['1.5000001,40,WATER','LEGACY']]){
  const result=assessBatchRow(base,assets,parseBatchRows(raw)[0],source);
  assert.equal(result.status,'UNDEFINED',raw+' '+source);
  assert.equal(result.governing,null);assert.ok(result.cases.every(c=>c.spacingM===null&&c.sourceId===null));
 }
 const legacy=assessBatchRow(base,{},parseBatchRows('1-1/2,40,WATER')[0],'LEGACY');assert.equal(legacy.status,'CALCULATED');assert.ok(legacy.cases.every(c=>c.odMm===48.26));
});
