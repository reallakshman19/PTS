import test from 'node:test';
import assert from 'node:assert/strict';
import {fittingGeometryBasis,fittingGeometryWarnings} from '../pipetools/js/network3d/fittingGeometryBasis.js';
import {renderRouteView} from '../pipetools/js/network3d/routeView.js';
import {physicalPath} from '../pipetools/js/network3d/physicalPath.js';
import {SAMPLE_ORTHO_3D} from '../pipetools/js/network3d/samples.js';
const a={id:'A',x:100,y:0,z:0},b={id:'B',x:0,y:100,z:0},member={id:'M',type:'ELBOW',startNodeId:'A',endNodeId:'B'};
const geometry=m=>({nodes:[a,b],segments:[m]});
const res={status:'CALCULATED',results:{componentResults:{M:{nominalMaxEquivalentStressMPa:100}}}};
const n3={routeWorkspace:true,routeAllowableSource:'Declared'};
test('sample is source chord, not an invented arc or physical bend qualification',()=>{
 const source=JSON.stringify(SAMPLE_ORTHO_3D),basis=fittingGeometryBasis(SAMPLE_ORTHO_3D);
 assert.equal(basis.status,'UNQUALIFIED');assert.equal(basis.records.length,1);
 assert.equal(basis.records[0].id,'SEG-2');assert.equal(basis.records[0].chordMm,4000);
 assert.match(fittingGeometryWarnings(basis)[0],/missing circular arc geometry.*Not a qualified physical fitting or validated SIF/);
 assert.equal(JSON.stringify(SAMPLE_ORTHO_3D),source);
});
test('even calculated chord with allowable is diagnostic, dashed and explicitly unqualified',()=>{
 const html=renderRouteView(geometry(member),res,30000,n3);
 assert.match(html,/Fitting geometry: UNQUALIFIED/);assert.match(html,/data-route-fitting-basis="UNQUALIFIED"/);
 assert.match(html,/data-route-screen-status="DIAGNOSTIC"/);assert.match(html,/stroke="#64748b"/);
 assert.match(html,/stroke-dasharray="7 5"/);assert.match(html,/100.00 MPa/);
 assert.match(html,/not assessed/);
});
test('legitimate arc retained, invalid arc rejected, actual geometry is not code or SIF qualification',()=>{
 const arc={centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2};
 const valid={...member,meta:{arc}};
 assert.equal(fittingGeometryBasis(geometry(valid)).records[0].radiusMm,100);
 assert.equal(fittingGeometryBasis(geometry(valid)).status,'DECLARED_ARCS');
 const path=physicalPath(valid,a,b);assert.ok(path.length>2);assert.ok(path.every(p=>Math.abs(Math.hypot(...p)-100)<1e-8));
 assert.match(renderRouteView(geometry(valid),res,30000,n3),/declared circular arc geometry; fitting flexibility, SIF and code qualification are separate/);
 assert.equal(fittingGeometryBasis(geometry({...member,meta:{arc:{...arc,sweepRad:Math.PI}}})).status,'UNQUALIFIED');
 assert.equal(fittingGeometryBasis(geometry({...member,type:'PIPE'})).status,'NOT_APPLICABLE');
});
