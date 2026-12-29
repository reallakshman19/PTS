import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fromIsoUxmlXml,toIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {verifyCii14NativeReview} from '../src/iso3d/cii14/cii14NativeReview.js';
import {CII_REVIEW_SCHEMA,CII_REVIEW_HOLD,stableJson} from '../src/iso3d/cii14/ciiReviewCustody.js';
import {planIsoSourceElbowRepairs} from '../src/iso3d/isoSourceElbowRepair.js';
import {planCii14ExactElbows} from '../src/iso3d/cii14/ciiExactElbowReview.js';
import {planCii14RigidReview} from '../src/iso3d/cii14/ciiRigidReview.js';
import {evaluateIsoReadiness} from '../src/iso3d/isoSolverReadiness.js';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {undoIsoDoc,redoIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {buildIsoExchange} from '../pipetools/js/iso3d/isoExchangeDownload.js';
const raw=fs.readFileSync(new URL('../fixtures/cii14-review-project-control.uxml',import.meta.url),'utf8');
test('CII14 review source stays blocked in actual solver and original roundtrip custody is exact',async()=>{
 const d=fromIsoUxmlXml(raw);assert.equal(d.cii14SourceReview.analysisRelease,'BLOCKED');assert.equal((await verifyCii14NativeReview(raw)).status,'VERIFIED_ORIGINAL_BYTES');
 assert.ok(evaluateIsoReadiness(d).blockers.includes(CII_REVIEW_HOLD));assert.equal(runIsoSolver(d).results,null);
 assert.throws(()=>toIsoPipingAdapterUxmlXml(d),/CII14_REVIEW_SOURCE_HOLD/);const x=buildIsoExchange(d);assert.equal(x.project,true);assert.equal(parseIsoUxmlGraph(x.xml).schemaVersion,CII_REVIEW_SCHEMA);
 const r=fromIsoUxmlXml(x.xml);assert.equal(r.cii14SourceReview.rawText,raw);assert.equal(stableJson(d.nodes),stableJson(r.nodes));assert.equal(stableJson(d.segments),stableJson(r.segments));assert.equal(stableJson(d.sourceMap),stableJson(r.sourceMap));assert.equal(runIsoSolver(r).results,null);
 const g=parseIsoUxmlGraph(x.xml);delete g.adapter.isoDocState.ciiReviewArchive;assert.throws(()=>fromIsoUxmlXml(serializeIsoUxmlGraph(g)),/CII14_REVIEW_ARCHIVE_CUSTODY/);
});
test('explicit far tangent owner and dry rigid review preserve original identities, exact weight, undo/redo and versioned UXML',async()=>{
 const d=fromIsoUxmlXml(raw),native=await verifyCii14NativeReview(raw),n=d.nodes.find(v=>v.meta.ciiStationId==='20');assert.equal(planIsoSourceElbowRepairs(d,.01).ok,false);
 const p=planIsoSourceElbowRepairs(d,.01,null,{relocateFarTangent:true,native});assert.ok(p.ok,p.error);const t=p.doc.nodes.find(v=>v.id===n.id);assert.deepEqual([t.x,t.y,t.z],[300,100,0]);assert.equal(t.meta.ciiStationId,'20');assert.equal(p.doc.segments.filter(s=>s.type==='ELBOW').length,1);assert.equal(p.doc.cii14SourceReview.farTangentReviews.length,1);
 const r=planCii14RigidReview(p.doc,native);assert.ok(r.ok,r.error);const weight=r.doc.segments.find(x=>x.meta.sourceComponentId==='NativeRigid');assert.equal(weight.type,'RIGID');assert.equal(weight.meta.massKg,123.4567/9.80665);assert.equal(weight.meta.ciiNativeDryWeightN,123.4567);assert.equal(r.doc.cii14SourceReview.rigidReviews.length,1);
 const u=undoIsoDoc(r.doc);assert.equal(u.cii14SourceReview.rigidReviews.length,0);assert.equal(u.segments.find(x=>x.meta.sourceComponentId==='NativeRigid').type,'PIPE');assert.equal(redoIsoDoc(u).cii14SourceReview.rigidReviews.length,1);
 const reopened=fromIsoUxmlXml(toIsoUxmlXml(r.doc));for(const k of ['nodes','segments','sourceMap','sourceTopologyBaseline','cii14SourceReview'])assert.equal(stableJson(reopened[k]),stableJson(r.doc[k]));assert.equal(runIsoSolver(reopened).results,null);
});
test('original mismatched native radius / weight and corrupted review archive refuse rather than guess',async()=>{
 const d=fromIsoUxmlXml(raw),native=await verifyCii14NativeReview(raw),bad={...native,bends:{...native.bends,rows:native.bends.rows.map(x=>({...x,radiusMm:101}))}};assert.equal(planIsoSourceElbowRepairs(d,.01,null,{relocateFarTangent:true,native:bad}).ok,false);
 const fake={...native,rigids:{...native.rigids,rows:native.rigids.rows.map(x=>({...x,weightN:999}))}};assert.equal(planCii14RigidReview(d,fake).ok,false);
 const g=parseIsoUxmlGraph(toIsoUxmlXml(d));g.adapter.isoDocState.ciiReviewArchive.sourceMap.nodes[0].x+=10;assert.throws(()=>fromIsoUxmlXml(serializeIsoUxmlGraph(g)),/CII14_REVIEW_ARCHIVE_CUSTODY/);
 const unverified=await verifyCii14NativeReview(raw.replace('geometry-review-only','altered'));assert.notEqual(unverified.status,'VERIFIED_ORIGINAL_BYTES');
});

test('exact source tangent group uses native radius and shows sub-mm correction; refuses arbitrary changed geometry',async()=>{
 const d=fromIsoUxmlXml(raw),native=await verifyCii14NativeReview(raw),p=planIsoSourceElbowRepairs(d,.01,null,{relocateFarTangent:true,native}),r=planCii14RigidReview(p.doc,native);
 const x=planCii14ExactElbows(r.doc,native);assert.ok(x.ok,x.error);assert.equal(x.doc.cii14SourceReview.exactElbowReviews.length,1);assert.equal(x.results[0].receipt.sourceRadiusMm,100);assert.ok(x.results[0].receipt.points.every(q=>q.correctionMm<=.002));
 assert.equal(stableJson(fromIsoUxmlXml(toIsoUxmlXml(x.doc)).cii14SourceReview),stableJson(x.doc.cii14SourceReview));
 const moved={...r.doc,nodes:r.doc.nodes.map((n,i)=>i? n:{...n,x:n.x+1})};assert.equal(planCii14ExactElbows(moved,native).ok,false);
 assert.equal(undoIsoDoc(x.doc).cii14SourceReview.exactElbowReviews.length,0);
});
