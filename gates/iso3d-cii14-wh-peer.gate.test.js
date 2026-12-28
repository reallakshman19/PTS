import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlParser.js';
import {previewCiiWhPeerReference,runCiiWhPeerReference} from '../src/iso3d/cii14/ciiWhPeerReference.js';
import {ciiPeerInputSha} from '../src/iso3d/cii14/ciiWhPeerInput.js';
import {evaluateIsoReadiness} from '../src/iso3d/isoSolverReadiness.js';
import {CII_REVIEW_HOLD} from '../src/iso3d/cii14/ciiReviewCustody.js';
const read=name=>fs.readFileSync(new URL('../fixtures/cii14-wh-peer-control'+name,import.meta.url),'utf8');
const fixture=()=>({doc:fromIsoUxmlXml(read('.uxml')),ref:JSON.parse(read('.json')),report:read('-report.txt')});
test('target-produced synthetic peer reference matches source engine and independent W+H equilibrium with unchanged source hold',async()=>{
 const {doc,ref,report}=fixture(),before=JSON.stringify(doc),p=await previewCiiWhPeerReference(doc,ref,report,true);assert.ok(p.ok,p.message);
 const result=await runCiiWhPeerReference(doc,p);assert.equal(result.status,'REFERENCE_MATCH_EXACT',result.message);
 const L=Math.hypot(99.8,.499),mass=(Math.PI*6.02*(114.3-6.02)*7800+Math.PI/4*(114.3-2*6.02)**2*999+Math.PI*20*(114.3+20)*140)*L*1e-9;
 assert.ok(Math.abs(result.massKg-mass)<1e-10);assert.ok(Math.abs(result.netReactionZ-(mass*9.80665-87.5))<1e-7);
 assert.equal(JSON.stringify(doc),before);assert.equal(result.engineeringQualified,false);assert.ok(evaluateIsoReadiness(doc).blockers.includes(CII_REVIEW_HOLD));
});
test('peer refuses missing confirmation, altered source hash or solver provenance, report, geometry, properties and stale preview',async()=>{
 const {doc,ref,report}=fixture();
 assert.equal((await previewCiiWhPeerReference(doc,ref,report,false)).ok,false);
 for(const edit of [r=>r.sourceSha256='0'.repeat(64),r=>r.engine.commit='0'.repeat(40),r=>r.input.geometry.segments[0].thickness=6,r=>r.input.geometry.nodes[1].x+=1,r=>r.input.settings.pressureMPa=1,r=>r.input.settings.accelerationMmS2[2]=-1,r=>r.input.settings.nodeOverrides[Object.keys(r.input.settings.nodeOverrides)[0]].loads.z=99]){
  const r=structuredClone(ref);edit(r);r.inputSha256=await ciiPeerInputSha(r.input);const p=await previewCiiWhPeerReference(doc,r,report,true);assert.equal(p.ok,false,JSON.stringify(p.summary));
 }
 assert.equal((await previewCiiWhPeerReference(doc,ref,report.replace('87.5','99.5'),true)).ok,false);
 const p=await previewCiiWhPeerReference(doc,ref,report,true);assert.ok(p.ok);assert.equal((await runCiiWhPeerReference({...doc},p)).status,'NOT_QUALIFIED');
 const altered=structuredClone(ref);altered.physical.totalMassKg+=1;const preview=await previewCiiWhPeerReference(doc,altered,report,true);assert.ok(preview.ok);assert.equal((await runCiiWhPeerReference(doc,preview)).status,'NOT_QUALIFIED');
});
