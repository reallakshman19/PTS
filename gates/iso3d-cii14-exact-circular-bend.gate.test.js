import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {exactCiiCircularTangent} from '../src/iso3d/cii14/ciiExactCircularTangent.js';
import {previewCii14ExactBendGroup,applyCii14ExactBendGroup,verifyCii14ExactBendGroupArchive} from '../src/iso3d/cii14/ciiExactBendGroup.js';
import {fromIsoUxmlXml,toIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
test('exact general-angle tangent radius and source angle, no hidden shrink',()=>{
 const R=381,t=R*Math.tan(Math.PI/8),corner=[0,0,0],a=[-t,0,0],b=[t/Math.SQRT2,t/Math.SQRT2,0],r=exactCiiCircularTangent(a,b,corner,45,R,114.3);
 assert.ok(r);assert.equal(r.radius,R);assert.ok(Math.abs(r.sweep-Math.PI/4)<1e-12);assert.ok(Math.abs(Math.hypot(...r.arrival.map((v,i)=>v-r.center[i]))-R)<1e-10);assert.equal(exactCiiCircularTangent(a,b,corner,45,R-1,114.3),null);assert.equal(exactCiiCircularTangent(a,b,corner,90,R,114.3),null);
});
test('explicit group refuses unsupported protected bend and retains original doc unchanged',async()=>{
 const d=fromIsoUxmlXml(fs.readFileSync(new URL('../fixtures/cii14-review-project-control.uxml',import.meta.url),'utf8')),ids=d.sourceMap.graph.components.filter(c=>c.rawAttributes?.['CII-ELEMENT-TYPE']==='BEND').map(c=>c.id),before=JSON.stringify(d);assert.ok(ids.length);
 const p=await previewCii14ExactBendGroup(d,ids,{rounding:true,retainNativeStations:false});assert.equal(p.ok,false);assert.match(p.error,/Protected bend corner/);assert.equal(JSON.stringify(d),before);
 const accepted=await previewCii14ExactBendGroup(d,ids,{rounding:true,retainNativeStations:true});assert.ok(accepted.ok,accepted.error);assert.ok(accepted.review.nativeStations.length);const applied=applyCii14ExactBendGroup(d,accepted);assert.equal(await verifyCii14ExactBendGroupArchive(fromIsoUxmlXml(toIsoUxmlXml(applied))),true);assert.equal(applied.cii14SourceReview.analysisRelease,'BLOCKED');
});
