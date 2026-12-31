import test from 'node:test';
import assert from 'node:assert/strict';
import {renderRouteDrawing,renderRouteView} from '../pipetools/js/network3d/routeView.js';
import {renderBoundaryResults} from '../pipetools/js/network3d/boundaryInputs.js';
import {resolveNetwork3dGeometry} from '../pipetools/js/network3d/ui.js';
const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:2000,y:0,z:0}],segments:[{id:'M',type:'PIPE',startNodeId:'A',endNodeId:'B'}]};
const result=(status,thermalLoadBasis)=>({status,results:{elementResults:{M:{nominalMaxEquivalentStressMPa:100}},thermalLoadBasis}});
const options={routeAllowableSource:'Explicit nominal threshold',routeResultCase:'W'};
test('unqualified, partial and missing-assessment screens cannot imply a pass',()=>{
 for(const status of ['PARTIAL','UNDEFINED','NOT_ASSESSED','NOT_QUALIFIED','FAILED',undefined]){
  const html=renderRouteDrawing(geometry,result(status),30000,options);
  assert.match(html,/data-route-screen-status="DIAGNOSTIC"/);assert.match(html,/stroke="#64748b"/);assert.doesNotMatch(html,/stroke="#10b981"|stroke="#38bdf8"/);assert.match(html,/diagnostic nominal ratio 48.3%/);assert.match(html,/code utilization not assessed/);
 }
 for(const opts of [{...options,routeAggregateStatus:'PARTIAL'},{}])assert.match(renderRouteDrawing(geometry,result('CALCULATED'),30000,opts),/data-route-screen-status="DIAGNOSTIC"/);
 assert.match(renderRouteDrawing(geometry,result('CALCULATED','MECHANICAL_ONLY_MISSING_THERMAL'),30000,options),/data-route-screen-status="DIAGNOSTIC"/);
 assert.match(renderRouteDrawing(geometry,result('CALCULATED'),undefined,options),/nominal screen unavailable/);
});
test('identified calculated nominal thresholds are labelled and never green',()=>{
 for(const [psi,stroke] of [[30000,'#38bdf8'],[17000,'#f59e0b'],[10000,'#ef4444']]){
  const html=renderRouteView(geometry,result('CALCULATED'),psi,options);
  assert.match(html,/data-route-screen-status="NOMINAL_SCREEN"/);assert.ok(html.includes('stroke="'+stroke+'"'));assert.match(html,/Explicit nominal threshold/);assert.match(html,/Case W/);assert.match(html,/code utilization not assessed/);assert.doesNotMatch(html,/#10b981/);
 }
});
test('empty JSON source has no geometry and populated canonical source is exact',()=>{
 const read=customJson=>resolveNetwork3dGeometry({network3d:{sourceMode:'customJson',customJson}});
 assert.equal(read('').geom.nodes.length,0);assert.deepEqual(read(JSON.stringify(geometry)).geom,geometry);
});
test('maximum nodal displacement includes free nodes independently of support reactions',()=>{
 const result={nodeResults:{A:{fixed:['x'],reaction:[0,0,1000,0,-2000000,0],displacement:[0,0,0,0,0,0]},B:{fixed:[],reaction:[0,0,0,0,0,0],displacement:[0,0,-7.898355,0,0,0]}}};
 const html=renderBoundaryResults(result);assert.match(html,/Maximum nodal displacement · B · Ux\/Uy\/Uz mm: 0.000 \/ 0.000 \/ -7.898 · Resultant 7.898 mm/);assert.match(html,/All-node displacement \(2\)/);assert.match(html,/Support reactions and support displacement/);
});
