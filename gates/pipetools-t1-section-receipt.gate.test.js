import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {catalogNominalSection,nominalPipeSection,nominalSectionValues} from '../pipetools/js/pipeSectionReceipt.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {exportRecordLines} from '../pipetools/js/catalogComparisonModel.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
import {renderBundleInputReview} from '../pipetools/js/bundle/bundleInputReview.js';
import {bundlePipeSection} from '../pipetools/js/bundle/bundleProperties.js';
import {toBundleHandoff} from '../pipetools/js/handoff/pipeHandoff.js';
import {hydrateBundleFromHandoff} from '../pipetools/js/bundle/bundleState.js';
const rows=['pipes','pipes-stainless'].flatMap(n=>JSON.parse(fs.readFileSync('data/normalized/'+n+'.json')).rows);
const near=(a,b)=>assert.ok(Math.abs(a-b)<Math.max(1,Math.abs(b))*1e-10,`${a} != ${b}`);
const specimenIds=['PIPE|NPS2|SCH40','PIPE|NPS4|SCH40','PIPE|NPS6|SCH40','PIPE|NPS8|SCH40','PIPE|NPS10|SCH40','PIPE|NPS12|SCH40','PIPE|NPS6|SCH80','PIPE|NPS6|SCH40S|MATA312TP304'];
for(const id of specimenIds)test('Independent circular annulus '+id,()=>{
 const r=rows.find(x=>x.id===id);assert.ok(r);
 const csv=fs.readFileSync('docs/Pipedata/'+r.source,'utf8').split(/\r?\n/);
 const original=csv[r.sourceRow-1].split(',');
 assert.equal(Number(original[2]),r.odMm);assert.equal(Number(original[3]),r.wallMm);
 if(r.momentOfInertiaSource!=null){assert.equal(Number(original[8]),r.momentOfInertiaSource);assert.match(csv[0],/9-M of I(?:,|$)/);}
 const d=r.odMm,t=r.wallMm,di=d-2*t,I=Math.PI*(d**4-di**4)/64,A=Math.PI*(d*d-di*di)/4;
 const s=catalogNominalSection(r);near(s.inertia,I);near(s.area,A);near(s.sectionModulus,2*I/d);
 near(nominalSectionValues(s,true).find(v=>v[0]==='Bending I')[1],I/25.4**4);
 const raw=componentPropertyFacts(r).find(f=>f.path==='momentOfInertiaSource');
 if(raw){assert.equal(raw.rawValue,r.momentOfInertiaSource);assert.equal(raw.unit,'');assert.match(raw.label,/unit unverified/);assert.match(exportRecordLines(r).find(v=>v.includes('"momentOfInertiaSource"')),/unit unverified/);}
 assert.match(renderPipeSpecInspector(r),/DERIVED_VALUE/);
});
for(const [d,t] of [[null,1],[168.3,null],[168.3,0],[168.3,84.15],[168.3,-1],[Infinity,1],[168.3,true]])test('Invalid geometry '+d+'/'+t,()=>assert.equal(nominalPipeSection(d,t),null));
test('Source value with an explicitly stated unit is retained',()=>{
 const fact=componentPropertyFacts({momentOfInertiaSource:{value:1171.02,unit:'cm⁴'}}).find(f=>f.path==='momentOfInertiaSource');
 assert.equal(fact.unit,'cm⁴');assert.doesNotMatch(fact.label,/unverified/);
});
test('Transfer then edit loop does not change rack source; receipt follows actual resolver',()=>{
 const r=rows.find(x=>x.id==='PIPE|NPS6|SCH40');
 const state=hydrateBundleFromHandoff({units:'SI',globals:{},loop:{},rackRows:[{id:1}],simpHeader:{},simpSegments:[],pipeCatalogRows:rows},toBundleHandoff(r));
 const former=renderBundleInputReview(state,'loop');assert.match(former,/OD 168\.3 mm · Wall 7\.11 mm/);
 const edited={...state,loop:{...state.loop,sch:'80.0',sectionRef:null}};
 const actual=bundlePipeSection(edited.loop,rows);assert.equal(actual.wallMm,10.97);
 const html=renderBundleInputReview(edited,'loop');assert.match(html,/Wall 10\.97 mm/);assert.doesNotMatch(html,/Wall 7\.11 mm/);
 assert.match(renderBundleInputReview(edited,'rack'),/Wall 7\.11 mm/);
 assert.match(renderBundleInputReview({...edited,units:'Imperial'},'loop'),/in⁴/);
 assert.match(renderBundleInputReview({...edited,loop:{...edited.loop,sch:'NONE'}},'loop'),/Geometry unavailable or invalid/);
});
