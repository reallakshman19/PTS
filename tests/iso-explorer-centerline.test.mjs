import test from 'node:test';import assert from 'node:assert/strict';
import {isoExplorerRecords} from '../pipetools/js/iso3d/isoLeftExplorer.js';
const R=304.8, arc=R*Math.PI/2,chord=R*Math.SQRT2;
const fmt=x=>String(Math.round(x*1000)/1000);
const model=(sign=1,radius=R,sweep=sign*Math.PI/2)=>({nodes:[{id:'N1',x:0,y:0,z:0},{id:'N2',x:R,y:sign*R,z:0}],
 segments:[{id:'F1',type:'ELBOW',startNodeId:'N1',endNodeId:'N2',diameter:219.1,thickness:8.18,meta:{bendRadiusMm:radius,arc:{sweepRad:sweep,centerMm:[0,sign*R,0],normal:[0,0,1]}}}]});
test('C1 valid 90 degree elbow explorer identifies physical centreline and chord separately',()=>{
 const d=model(),before=JSON.stringify(d),detail=isoExplorerRecords(d).fittings[0].detail;
 assert.match(detail,new RegExp(fmt(arc)+' mm centerline'));assert.match(detail,new RegExp(fmt(chord)+' mm chord'));
 assert.equal(JSON.stringify(d),before);
});
test('C2 mirrored arc length invariant; missing/nonfinite radius or sweep cannot silently qualify as centerline',()=>{
 const detail=isoExplorerRecords(model(-1)).fittings[0].detail;
 assert.match(detail,new RegExp(fmt(arc)+' mm centerline'));
 for(const d of [model(1,null),model(1,NaN),model(1,R,NaN),model(1,R,0)]){
  const label=isoExplorerRecords(d).fittings[0].detail;assert.match(label,/Centerline unset/);assert.match(label,new RegExp(fmt(chord)+' mm chord'));
 }
});
