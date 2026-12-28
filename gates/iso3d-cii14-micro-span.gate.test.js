import test from 'node:test';import assert from 'node:assert/strict';import {proposeCiiMicroSpan,matchCiiMicroSpanReceipt} from '../src/iso3d/cii14/ciiMicroSpanReview.js';
const base={pipe:{id:'pipe'},keep:{id:'station',station:5,point:[0,0,0]},remove:{id:'tangent',station:null,point:[.0005,0,0]},arc:{id:'bend',radius:100,center:[.0005,100,0],sweep:Math.PI/2},far:{id:'far',point:[100.0005,100,0]}};
test('reviewed shared tangent preserves exact radius and fixed far point; refuses source ownership and out-of-bound edits',()=>{
 const r=proposeCiiMicroSpan(base);assert.ok(r.ok,r.reason);assert.equal(r.radiusMm,100);assert.deepEqual(r.farPoint,base.far.point);for(const p of [r.arrival,r.departure])assert.ok(Math.abs(Math.hypot(...p.map((x,i)=>x-r.newCenter[i]))-100)<1e-11);
 assert.equal(proposeCiiMicroSpan({...base,remove:{...base.remove,station:6}}).ok,false);
 assert.equal(proposeCiiMicroSpan({...base,remove:{...base.remove,protected:true}}).ok,false);
 assert.equal(proposeCiiMicroSpan({...base,remove:{...base.remove,point:[.003,0,0]}}).ok,false);
 const a={...r,tangentMismatchRad:1e-6,sourceRecordId:'s',arcSourceRecordId:'e'};assert.ok(matchCiiMicroSpanReceipt(a,{...a},true));assert.equal(matchCiiMicroSpanReceipt(a,{...a,newCenter:[1,2,3]},true),false);assert.equal(matchCiiMicroSpanReceipt(a,{...a,station:8},true),false);assert.equal(matchCiiMicroSpanReceipt(a,{...a,removeId:'other'},true),false);assert.ok(matchCiiMicroSpanReceipt(a,{...a,removeId:'peer'}));
});
import {previewCii14MicroSpan,applyCii14MicroSpan,verifyCii14MicroSpanArchive} from '../src/iso3d/cii14/ciiMicroSpanReview.js';
test('actual transaction preserves native element ownership, fixed other stations, and rejects protected or stale candidates',()=>{
 const node=(id,point,station)=>({id,x:point[0],y:point[1],z:point[2],restraint:'FREE',meta:station?{ciiStationId:station}:{}});
 const seg=(id,startNodeId,endNodeId,type,sourceComponentId,arc)=>({id,startNodeId,endNodeId,type,meta:{sourceComponentId,...(arc?{bendRadiusMm:100,arc:{centerMm:arc,sweepRad:Math.PI/2}}:{})}});
 const nodes=[node('p',[-100,-100,0],4),node('station',[0,0,0],5),node('tangent',[.0005,0,0]),node('far',[100.0005,100,0],6)];
 const segments=[seg('up','p','station','ELBOW','up',[0,-100,0]),seg('pipe','station','tangent','PIPE','s'),seg('bend','tangent','far','ELBOW','e',[.0005,100,0])];
 const sourceMap={nodes,segments,graph:{components:[{id:'s',rawAttributes:{'CII-ELEMENT':5}},{id:'e',rawAttributes:{'CII-ELEMENT':5}}]}};
 const doc={nodes,segments,sourceMap,history:{past:[],future:[]},cii14SourceReview:{exactBendGroup:{shortSpans:[{memberId:'pipe'}]}}};
 const p=previewCii14MicroSpan(doc,['pipe'],true);assert.ok(p.ok,p.reason);assert.equal(p.receipts[0].sourceElement,5);assert.equal(p.nodes.length,3);assert.equal(p.segments.length,2);
 assert.equal(applyCii14MicroSpan({...doc},p),null);const d=applyCii14MicroSpan(doc,p);assert.ok(verifyCii14MicroSpanArchive(d));assert.deepEqual(d.nodes.find(n=>n.id==='far'),nodes[3]);
 const bad={...doc,sourceMap:{...sourceMap,graph:{components:[{id:'s',rawAttributes:{'CII-ELEMENT':6}},{id:'e',rawAttributes:{'CII-ELEMENT':5}}]}}};assert.equal(previewCii14MicroSpan(bad,['pipe'],true).ok,false);
 assert.equal(previewCii14MicroSpan({...doc,nodes:nodes.map(n=>n.id==='tangent'?{...n,restraint:'ANCHOR'}:n)},['pipe'],true).ok,false);
});
