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
