import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analysisNavigation,analysisGroupTarget} from '../pipetools/js/bundle/analysisNavigationModel.js';
import {createInitialBundleState,setBundleSubTab} from '../pipetools/js/bundle/bundleState.js';
import {reconcileVisibleNavigation} from '../pipetools/js/settings/analysisVisibility.js';
import {solveRack} from '../pipetools/js/bundle/bundleMath.js';

test('only 2D and 3D primary routes; legacy calculation tabs stay valid',()=>{
 const groups={loop:'2d',screening2d:'2d',rack:'2d',simp:'3d',project:'3d'};
 for(const [tab,group] of Object.entries(groups)){
  const b={...createInitialBundleState(),activeSubTab:tab};
  assert.equal(analysisNavigation(b,{showAdvanced3d:true}).group,group);
 }
 const ui=readFileSync(new URL('../pipetools/js/bundle/analysisNavigationView.js',import.meta.url),'utf8');
 assert.match(ui,/tab\('2d','2D'\).*tab\('3d','3D'\)/);
 assert.match(ui,/aria-haspopup="dialog"/);
});
test('rack is an owned popup of 2D and closing restores exact prior calculation',()=>{
 let b=createInitialBundleState();
 b=setBundleSubTab(b,'screening2d');
 const prior=structuredClone(b);
 b=setBundleSubTab(b,'rack');
 assert.equal(analysisNavigation(b).rackOpen,true);
 assert.equal(analysisGroupTarget(b,{},'2d'),'screening2d');
 b=setBundleSubTab(b,analysisGroupTarget(b,{},'2d'));
 assert.equal(b.activeSubTab,'screening2d');
 for(const k of ['loop','rackRows','globals','simpSegments','simpHeader','screening2d','units'])assert.deepEqual(b[k],prior[k]);
});
test('utility choices preserve respective dimension and last calculation; hidden advanced state degrades to simplified',()=>{
 let b=setBundleSubTab(createInitialBundleState(),'screening2d');
 b=setBundleSubTab(b,'simp');b=setBundleSubTab(b,'project');b=setBundleSubTab(b,'debug');
 assert.equal(analysisNavigation(b,{showAdvanced3d:true}).group,'3d');
 assert.equal(analysisGroupTarget(b,{showAdvanced3d:true},'3d'),'project');
 assert.equal(analysisGroupTarget(b,{showAdvanced3d:false},'3d'),'simp');
 assert.equal(analysisGroupTarget(b,{},'2d'),'screening2d');
 const state={settings:{showAdvanced3d:false},activeModule:'2D Bundle Calc',bundleState:setBundleSubTab(b,'project')};
 reconcileVisibleNavigation(state);assert.equal(state.bundleState.activeSubTab,'simp');
});
test('legacy saved rack and malformed remembered mode never promote an invalid route',()=>{
 const initial=createInitialBundleState(),old={...initial,activeSubTab:'rack',analysis2dMode:'not-a-tool'};
 assert.equal(analysisGroupTarget(old,{},'2d'),'loop');
 assert.equal(setBundleSubTab(old,'NOT_A_TAB'),old);
 assert.equal(analysisNavigation(old).group,'2d');
});
test('navigation never changes rack calculation result, row ownership or numerical settings',()=>{
 const b=createInitialBundleState(),before=solveRack(b);
 let c=setBundleSubTab(b,'rack');c=setBundleSubTab(c,'simp');c=setBundleSubTab(c,'screening2d');c=setBundleSubTab(c,'rack');
 const after=solveRack(c);
 assert.deepEqual(after,before);
 assert.strictEqual(c.rackRows,b.rackRows);assert.strictEqual(c.globals,b.globals);
});

import {renderDbSubView,renderRackSubView} from '../pipetools/js/bundle/bundleSubViews.js';
import {SPL2_DB} from '../spl2-bundle/js/spl2/spl2_database.js';
import {bundleClearance} from '../pipetools/js/bundle/bundleRackLoads.js';
test('SPL2 utility renders its entire named catalog, ignoring expanded-only records',()=>{
 const b=createInitialBundleState();b.pipeCatalogRows=[{id:'NEW',nps:0.125,schedule:'40',odMm:10.3,wallMm:1.73}];
 const html=renderDbSubView(b);assert.match(html,/Legacy SPL2 schedule reference only/);
 assert.equal((html.match(/<tr><td class="sticky-col">/g)??[]).length,Object.keys(SPL2_DB.pipe_schedules).length);
 assert.match(html,/<td class="sticky-col">80<\/td>/);assert.doesNotMatch(html,/<td class="sticky-col">0\.125<\/td>/);
});
function qualifiedRack(){
 const b=createInitialBundleState({bundleUnits:'SI'});b.globals.rackMinFrequencyHz=.1;
 Object.assign(b.rackRows[0],{nps:'4',sch:'40',sectionRef:{id:'fixture',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:16.1},temp:100,installTemp:20,allowablePsi:200000,spacing:1,loopDepth:5,loopWidth:4});return b;
}
test('selected combined or code scope cannot produce a false aggregate green',()=>{
 const b=qualifiedRack(),base=solveRack(b);
 assert.equal(base.globalStatus,'PASS');
 for(const pressureMPa of [-1,null,0,1]){
  const r=solveRack({...b,rackRows:[{...b.rackRows[0],loadCaseMode:'COMBINED',pressureMPa}]});
  assert.equal(r.globalStatus,'PARTIAL');assert.equal(r.rows[0].status,'PARTIAL');
  assert.equal(r.rows[0].stress,base.rows[0].stress);assert.equal(r.rows[0].freq,base.rows[0].freq);
  if(pressureMPa<0){assert.equal(r.rows[0].combined.status,'NOT_ASSESSED');assert.match(renderRackSubView({...b,rackRows:[{...b.rackRows[0],loadCaseMode:'COMBINED',pressureMPa}]},r),/Concurrent cases · NOT_ASSESSED/);}
 }
 const bad=solveRack({...b,rackRows:[{...b.rackRows[0],codeCaseSpecText:'{"edition":"unsupported"}'}]});
 assert.equal(bad.rows[0].codeAssessment.status,'NOT_ASSESSED');assert.equal(bad.globalStatus,'PARTIAL');
});
test('invalid insulation leaves valid thermal result, holds envelope and concurrent assessment',()=>{
 const b=qualifiedRack(),base=solveRack(b);Object.assign(b.rackRows[0],{insul:-100,loadCaseMode:'COMBINED',pressureMPa:0});
 const r=solveRack(b);assert.equal(r.clearance,null);assert.equal(r.rows[0].mass.ins,null);assert.equal(r.rows[0].freq,null);assert.equal(r.rows[0].stress,base.rows[0].stress);
 assert.equal(r.rows[0].combined.status,'NOT_ASSESSED');assert.equal(r.globalStatus,'PARTIAL');
 const html=renderRackSubView(b,r);assert.match(html,/Rack drawing unavailable/);assert.match(html,/Insulation thickness must be finite and non-negative/);assert.match(html,/Section envelope width: Unavailable/);
 assert.equal(bundleClearance([{lineId:1,od_in:4,insul_in:-5}],100),null);assert.equal(bundleClearance([{lineId:1,od_in:0,insul_in:0}],100),null);
 b.rackRows[0].insul=0;assert.ok(solveRack(b).clearance.widthMm>0);
});
test('invalid frequency limit or factor cannot promote a rack screen',()=>{
 const b=qualifiedRack(),base=solveRack(b);
 for(const rackMinFrequencyHz of [-1,0,null]){const r=solveRack({...b,globals:{...b.globals,rackMinFrequencyHz}});assert.equal(r.globalStatus,'PARTIAL');assert.equal(r.rows[0].freq,base.rows[0].freq);assert.ok(r.rows[0].errors.some(e=>e.includes('Minimum estimated frequency')));}
 for(const freqFactorC of [-1,0,null]){const r=solveRack({...b,globals:{...b.globals,freqFactorC}});assert.equal(r.globalStatus,'PARTIAL');assert.equal(r.rows[0].freq,null);assert.ok(r.rows[0].errors.some(e=>e.includes('Natural frequency factor')));}
});

import {screeningSchematic} from '../pipetools/js/bundle/screeningSchematic.js';
test('screening drawing follows entered geometry, units, signed loads and restraint policy',()=>{
 const base={legA_ft:10,legB_ft:20,load_lbf:-100,w_lbf_ft:25,restraintPolicy:'FREE_EXPANSION'};
 const cant=screeningSchematic(base,'SI','CANTILEVER_END_LOAD',true);
 assert.match(cant,/Fixed–free cantilever/);assert.match(cant,/Span L = 6.096 m/);assert.match(cant,/P = -444.82 N/);
 assert.match(cant,/M278,122v-28/); // negative force reverses the displayed arrow, not the result
 const simple=screeningSchematic(base,'Imperial','SIMPLE_SPAN_DISTRIBUTED',true);
 assert.match(simple,/Uniform load w = 25 lbf\/ft/);assert.match(simple,/Roller \(ideal\)/);
 const z=screeningSchematic(base,'SI','Z_SHAPE',true);
 assert.match(z,/M40,139H166V66H272/);assert.match(z,/start datum only/);assert.doesNotMatch(z,/Both ends anchored/);
 const invalid=screeningSchematic({...base,legB_ft:-1},'SI','L_SHAPE',true);
 assert.match(invalid,/Geometry unavailable/);assert.doesNotMatch(invalid,/class="model-line"/);
});
