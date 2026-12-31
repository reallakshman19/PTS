import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {applySearchToRows,searchHandoffIssue,parseEngineeringSearch} from '../pipetools/js/search/search.js';
import {renderSearchStrip} from '../pipetools/js/search/searchStripView.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
import {toPipeSpanHandoff} from '../pipetools/js/handoff/pipeHandoff.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {resolveSpanRow,calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';

const src={id:'PIPE|NPS6|SCH40',componentType:'PIPE',nps:'6',dn:150,schedule:'40',odMm:168.3,wallMm:7.11,materialFamily:'CS',dataStatus:'READY'};
const fixtures=[src,
 {id:'RF',componentType:'FLANGE',facing:'RF',nps:'6',classRating:'150'},
 {id:'RTJ',componentType:'FLANGE',facing:'RTJ',nps:'6',classRating:'150'},
 {id:'GATE',componentType:'VALVE',valveType:'GATE',nps:'8'},
 {id:'BALL',componentType:'VALVE',valveType:'BALL',nps:'8'}];
test('DB02 contradictory lexical constraints are review-only, not exact; numeric conflicts remain empty',()=>{
 for(const query of ['FLANGE 6" CL150 RF RTJ','GATE BALL 8"']){
  const r=applySearchToRows(query,fixtures);
  assert.equal(r.parsed.conflicting,true);
  assert.ok(r.results.length>0);
  assert.ok(r.results.every(x=>x.matchType==='conflicting-query'));
  assert.match(r.parsed.warnings.join(' '),/Conflicting/);
  const search={query,globalCount:r.rows.length,matchType:r.results[0].matchType,warnings:r.parsed.warnings};
  assert.match(renderSearchStrip({search}),/review candidate/);
  assert.match(renderSearchStrip({search}),/Unresolved search/);
  assert.ok(searchHandoffIssue(search));
 }
 assert.equal(applySearchToRows('PIPE DN150 DN200',fixtures).rows.length,0);
 assert.equal(parseEngineeringSearch('BALL VALVE FULL BORE 8"').conflicting,undefined);
});
test('DB02 unsupported ASTM grade remains unresolved and transfer disabled; exact selection is transferable',()=>{
 const result=applySearchToRows('PIPE DN150 SCH40 ASTM A106',fixtures);
 assert.ok(result.parsed.warnings.some(w=>w.includes('Material specification unresolved')));
 const search={matchType:result.results[0].matchType};
 assert.equal(search.matchType,'partial-query');
 const html=renderPipeSpecInspector(src,{},search);
 assert.match(html,/data-handoff-target="pipe-span" disabled/);
 assert.match(html,/data-handoff-target="bundle" disabled/);
 assert.match(html,/Copy JSON/);
 const exact=applySearchToRows('PIPE DN150 SCH40',fixtures);
 assert.equal(exact.results[0].matchType,'structured');
 assert.equal(searchHandoffIssue({matchType:'structured'}),null);
 assert.doesNotMatch(renderPipeSpecInspector(src,{}, {matchType:'structured'}),/data-handoff-target="pipe-span" disabled/);
});
test('DB03 insulation is never invented from NPS; missing, explicit target override, exact source and legacy are distinct',()=>{
 const h=toPipeSpanHandoff(src).spanPatch;
 assert.equal(h.customRow.insulationMm,null);
 assert.equal(h.handoffSource.insulationSourceBasis,'NOT_STATED');
 assert.equal(resolveSpanRow({...h,insulation:'INSULATED'}).row.insulationMm,null);
 assert.match(resolveSpanRow({...h,insulation:'INSULATED'}).errors.join(' '),/positive insulation thickness/);
 assert.ok(calculatePipeSpan({...h,insulation:'BARE'}).governingSpanM>0);
 assert.equal(resolveSpanRow({...h,insulation:'INSULATED',insulationThicknessMm:25}).row.insulationMm,25);
 const legacy={...h,handoffSource:{id:src.id},customRow:{...h.customRow,insulationMm:100}};
 assert.equal(resolveSpanRow(legacy).row.insulationMm,null);
 const known=toPipeSpanHandoff({...src,insulationMm:{value:50,basis:'SOURCE_VALUE'}}).spanPatch;
 assert.equal(known.handoffSource.insulationSourceBasis,'SOURCE_VALUE');
 assert.equal(resolveSpanRow(known).row.insulationMm,50);
 assert.equal(resolveSpanRow({...known,insulationThicknessMm:20}).row.insulationMm,20);
 for(const value of [null,-1,100,{value:100,basis:'DERIVED'}])assert.equal(toPipeSpanHandoff({...src,insulationMm:value}).spanPatch.customRow.insulationMm,null);
});
test('DB04 actual PARTIAL reducer source reasons open by default, preserving export and dimensions',()=>{
 const rows=JSON.parse(fs.readFileSync('data/normalized/reducers.json','utf8')).rows;
 const recovered=normalizePipeSpecRow(rows.find(r=>r.id==='REDUCER|CONCENTRIC|NPS0+3/4|NPS0+1/2|SCH100'));
 assert.match(renderPipeSpecInspector(recovered),/Recovered source field/);
 const unresolved=normalizePipeSpecRow(rows.find(r=>r.id==='REDUCER|CONCENTRIC|NPS0+3/4|NPS0+3/8|SCH100'));
 assert.match(renderPipeSpecInspector(unresolved),/Unavailable source field/);
 const partial=rows.filter(r=>r.dataStatus==='PARTIAL');
 assert.ok(partial.length>0);
 for(const row of partial){
  const html=renderPipeSpecInspector(row,{showSourceEngineeringStatus:false});
  assert.match(html,/detail-provenance" open/);
  assert.match(html,/Source note/);
  assert.match(html,/Unavailable source field/);
  assert.match(html,/Copy JSON/);
 }
});
