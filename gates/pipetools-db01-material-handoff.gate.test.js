import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {toPipeSpanHandoff} from '../pipetools/js/handoff/pipeHandoff.js';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';

const dir=new URL('../data/normalized/',import.meta.url);
const rows=readdirSync(dir).filter(f=>/^pipes.*\.json$/.test(f)).flatMap(f=>JSON.parse(readFileSync(new URL(f,dir))).rows).map(normalizePipeSpecRow);
const get=id=>rows.find(r=>r.id===id);
const tp304=get('PIPE|NPS0+1/2|SCH10S|MATA312TP304');
const duplex=get('PIPE|NPS0+1/2|SCH10S|MATA790S31803');
test('DB01 preserves source austenitic grade, supported family, geometry and explicit provenance',()=>{
  const {spanPatch:s}=toPipeSpanHandoff(tp304);
  assert.equal(s.material,'SS'); assert.equal(s.materialGrade,'A312 TP304');
  assert.equal(s.handoffSource.materialFamily,'SS');assert.equal(s.customRow.odMm,21.3);assert.equal(s.customRow.thicknessMm,2.11);
  assert.equal(s.materialCurveKey,'FAMILY');assert.equal(s.materialPropertySource,'');
  const actual=calculatePipeSpan(s);assert.equal(actual.status,'CALCULATED');
  assert.equal(actual.engineering.materialProperties.grade,'A312 TP304');
  assert.match(actual.warnings.join(' '),/density and allowable remain user-entered/);
  assert.match(renderPipeSpecInspector(tp304),/QMS reference: SS/);
  assert.equal(calculatePipeSpan({...s,material:'CS'}).status,'UNDEFINED');
  assert.equal(calculatePipeSpan({...s,materialGrade:''}).status,'UNDEFINED');
});
test('DB01 unsupported catalogue family, unknown and conflicting identities stay unresolved',()=>{
  for(const row of [duplex,{...tp304,materialFamily:'SDSS'},{...tp304,materialFamily:'CS'},{...tp304,materialFamily:'',material:'unknown'}]){
    const {spanPatch:s}=toPipeSpanHandoff(row);
    assert.equal(s.material,'UNSPECIFIED');assert.ok(s.handoffSource.materialIssue);
    for(const material of ['UNSPECIFIED','CS','SS']){
      const result=calculatePipeSpan({...s,material});
      assert.equal(result.status,'UNDEFINED');assert.equal(result.engineering,null);
    }
    assert.match(renderPipeSpecInspector(row),/Material: /);
  }
});
test('DB01 stale bound source must not be solved under receiving material defaults',()=>{
  const {spanPatch:s}=toPipeSpanHandoff(tp304);
  const legacy={...s,material:'CS',materialGrade:'',handoffSource:{id:tp304.id,material:tp304.material}};
  assert.equal(calculatePipeSpan(legacy).status,'UNDEFINED');
  assert.equal(calculatePipeSpan({...legacy,material:'SS',materialGrade:tp304.material}).status,'CALCULATED');
});
test('DB01 all actual geometry-valid catalogue row occurrences resolve supported families or explicit HOLD',()=>{
  const counts={};
  for(const row of rows){const h=toPipeSpanHandoff(row);if(!h.ok)continue;
    const {spanPatch:s}=h,family=row.materialFamily;counts[family]=(counts[family]??0)+1;
    if(['CS','SS'].includes(family)){assert.equal(s.material,family,row.id);assert.equal(s.handoffSource.materialIssue,null,row.id);}
    else{assert.equal(s.material,'UNSPECIFIED',row.id);assert.ok(s.handoffSource.materialIssue,row.id);}
  }
  assert.deepEqual(counts,{CS:723,SS:320,DSS:160,SDSS:160});
});
