import test from 'node:test';
import assert from 'node:assert/strict';
import {projectionViewBox} from '../pipetools/js/network3d/projectionViewport.js';
import {renderRouteView} from '../pipetools/js/network3d/routeView.js';
const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:100,y:0,z:0}],segments:[{id:'M',type:'PIPE',startNodeId:'A',endNodeId:'B'}]};
test('projection navigation changes viewBox only; fit restores original limits',()=>{
 const fit=[-100,-100,400,200],geometryBefore=JSON.stringify(geometry);
 assert.deepEqual(projectionViewBox(fit),fit);assert.deepEqual(projectionViewBox(fit,{zoom:2,x:.25,y:-.25}),[100,-100,200,100]);
 assert.deepEqual(projectionViewBox(fit,{zoom:1,x:0,y:0}),fit);assert.equal(projectionViewBox(fit,{zoom:100})[2],50);
 assert.equal(JSON.stringify(geometry),geometryBefore);
});
test('static projection viewport has honest navigation, neutral screen, and old control selectors',()=>{
 const html=renderRouteView(geometry,{status:'PARTIAL',results:{elementResults:{M:{nominalMaxEquivalentStressMPa:100}}}},30000,{routeWorkspace:true,routeAllowableSource:'Declared'});
 for(const key of ['fit','in','out','left','right','up','down','expand'])assert.ok(html.includes('data-projection-action="'+key+'"'));
 assert.match(html,/2D projections of 3D route/);assert.match(html,/data-route-screen-status="DIAGNOSTIC"/);
 assert.match(html,/data-route-view/);assert.match(html,/data-route-deformed/);assert.match(html,/data-route-samples/);assert.match(html,/code utilization not assessed/);
 const other=renderRouteView(geometry,null,null,{});assert.doesNotMatch(other,/data-network-projection/);
});
