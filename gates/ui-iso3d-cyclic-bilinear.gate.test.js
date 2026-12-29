import test from 'node:test';
import assert from 'node:assert/strict';
import {runCyclicBilinearFrame} from '../src/iso3d/cii14/cyclicBilinearFrame.js';
import {prepareCyclicGravityInput} from '../src/iso3d/cii14/cyclicGravityInput.js';
import {createPrecisionReferenceEngine} from '../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {nextFrictionReference} from '../src/iso3d/solvers/engine/frame/finiteFriction.js';
import {compileIsoToGeometry} from '../src/iso3d/isoSolverReadiness.js';
import {renderIsoCyclicBilinear} from '../pipetools/js/iso3d/isoCyclicBilinearView.js';
import {cyclicFixture,cyclicOracle,cyclicBenchmark} from '../tests/fixtures/cyclic-bilinear-analytical.mjs';

const frame=createPrecisionReferenceEngine();
const run=input=>runCyclicBilinearFrame(input,{solveTrial:q=>{const result=frame.runSolver(q.methodId,q.input);return {status:result.status,result};},nextContactReference:nextFrictionReference});
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const hash=async x=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x)))).toString('hex');
const near=(a,b,tol)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${a} vs ${b} allowed ${tol}`);
async function verify(input){
 const original=structuredClone(input),expected=cyclicOracle(input),r=await run(input);
 assert.equal(r.status,'REFERENCE_CALCULATED',r.reason);assert.deepEqual(input,original);assert.equal(r.acceptedSteps,expected.length);assert.equal(r.engineeringQualified,false);
 const checks=[];
 for(const [i,step] of r.history.entries()){
  const e=expected[i];assert.equal(step.loadFactor,e.f);
  for(const [j,l] of step.lawChecks.entries()){
   const o=e.laws[j];assert.equal(l.id,o.id);assert.equal(l.branch,o.branch);
   near(l.actualReactionN,o.reactionN,1e-5);near(l.qMm,o.qMm,1e-7);near(l.tangentNPerMm,o.tangentNPerMm,1e-6);
   near(l.plasticDisplacementMm,o.plasticDisplacementMm,1e-7);near(l.backstressN,o.backstressN,1e-5);near(l.dissipationNmm,o.dissipationNmm,1e-5);
   checks.push(l.branch);
  }
  const A=step.frame.results.nodeResults.A;near(A.reaction[2],e.rootZ,1e-5);near(A.reaction[4],e.rootMomentY,.01);
 }
 const {resultSha256,...body}=r;assert.equal(await hash(body),resultSha256);assert.equal(r.inputSha256,await hash(input));
 return {r,checks};
}
test('critical 1: real frame elastic signed law and root equilibrium',async()=>{
 const {r}=await verify(cyclicFixture({loadFactors:[0,.1]}));assert.equal(r.history[1].lawChecks[0].branch,'ELASTIC');
});
test('critical 2: real frame plastic loading and finite tangent/dissipation',async()=>{
 const {r,checks}=await verify(cyclicFixture({loadFactors:[0,1,2]}));
 assert.ok(checks.includes('YIELD_NEGATIVE'));assert.ok(r.history.at(-1).lawChecks[0].dissipationNmm>0);
});
test('critical 3: elastic unloading preserves accepted plastic displacement',async()=>{
 const {r}=await verify(cyclicFixture({loadFactors:[0,1,2,1.95]}));
 assert.equal(r.history[3].lawChecks[0].branch,'ELASTIC');
 assert.equal(r.history[3].lawChecks[0].plasticDisplacementMm,r.history[2].lawChecks[0].plasticDisplacementMm);
});
test('critical 4: reverse yielding and path-dependent reload with independent signed root',async()=>{
 const {r,checks}=await verify(cyclicFixture());
 assert.ok(checks.includes('YIELD_NEGATIVE')&&checks.includes('YIELD_POSITIVE'));
 assert.ok(r.history.at(-1).lawChecks[0].dissipationNmm>r.history[3].lawChecks[0].dissipationNmm);
});
test('critical 5: mirrored unilateral lift-off and recontact retain plastic settlement, no tensile restraint',async()=>{
 for(const direction of ['POSITIVE_FREE','NEGATIVE_FREE']){
  const {r,checks}=await verify(cyclicFixture({direction,reverseNormal:direction==='NEGATIVE_FREE',loadFactors:[0,.1,1,2,1.95,0,-1,0,2]}));
  assert.ok(checks.includes('OPEN')&&checks.includes('YIELD_NEGATIVE'));
  for(const step of r.history){const l=step.lawChecks[0];assert.ok(l.actualReactionN>=-1e-8);if(l.branch==='OPEN')near(l.actualReactionN,0,1e-8);}
 }
});
test('critical 6: two coupled frame restraints with different laws and shared equilibrium',async()=>{await verify(cyclicFixture({coupled:true}));});
test('critical 7: rejected nonlinear increment does not commit plastic state or later history',async()=>{
 const i=cyclicFixture({loadFactors:[0,1,-1],iterationLimit:1}),r=await run(i);assert.equal(r.status,'REFERENCE_REJECTED');assert.equal(r.acceptedSteps,1);assert.equal(r.history[0].lawChecks[0].plasticDisplacementMm,0);assert.match(r.reason,/budget exhausted/);
});
test('critical 8: equal slopes produce signed linear response, zero permanent displacement across reversal',async()=>{
 const i=cyclicFixture({loadFactors:[0,1,-1,0]}),{E,L,D,t,rho,g,k1}=cyclicBenchmark;
 i.laws[0].k2NPerMm=k1;
 const r=await run(i);assert.equal(r.status,'REFERENCE_CALCULATED',r.reason);
 const I=Math.PI*(D**4-(D-2*t)**4)/64,mass=Math.PI*(D**2-(D-2*t)**2)*L*rho/4e9,C=L**3/(3*E*I);
 for(const s of r.history){
  const q=-mass*g*s.loadFactor*L**3/(8*E*I)/(1+k1*C),x=s.lawChecks[0];
  near(x.qMm,q,1e-7);near(x.actualReactionN,-k1*q,1e-5);near(x.plasticDisplacementMm,0,1e-12);near(x.dissipationNmm,0,1e-12);assert.equal(x.branch,'LINEAR_EQUAL_SLOPES');
 }
});
test('general 1: explicit basis, zero tangent and absent inputs never masquerade as postyield',async()=>{
 for(const edit of [i=>{i.laws[0].cyclicBasis='MONOTONIC_ELASTIC_BRANCH';},i=>{i.laws[0].k2NPerMm=0;},i=>{i.loadFactors=[null];}]){
  const i=cyclicFixture();edit(i);const r=await run(i);assert.equal(r.status,'REFERENCE_REJECTED');assert.equal(r.acceptedSteps,0);assert.equal(r.engineeringQualified,false);
 }
});
test('general 2: member pressure/wind, node terms and overrides cannot silently contaminate gravity history',async()=>{
 const i=cyclicFixture();i.geometry.segments[0].meta.pressure={internalMPa:1};i.geometry.segments[0].meta.wind={enabled:true};i.settings.nodeLoadTerms=[{nodeId:'B',valueN:100}];i.settings.nodeOverrides={B:{loads:{z:100}}};
 const before=structuredClone(i),rejected=await run(i);assert.equal(rejected.status,'REFERENCE_REJECTED');assert.match(rejected.reason,/Non-gravity action/);
 const projected=prepareCyclicGravityInput(i,{accelerationMmS2:i.settings.accelerationMmS2});assert.deepEqual(i,before);assert.ok(projected.omittedActions.length>=4);
 await verify(projected);
});
test('general 3: current PTS geometry projection, blank editable law controls and existing model immutability',async()=>{
 const i=cyclicFixture(),doc={nodes:i.geometry.nodes,segments:i.geometry.segments};
 const iso={doc,solverConfig:{linearSolver:'sparse',accelerationMmS2:i.settings.accelerationMmS2,wind:{enabled:true},pressureThrusts:[]}};
 const before=structuredClone(iso),p=compileIsoToGeometry(iso.doc,iso.solverConfig);
 const projected=prepareCyclicGravityInput({geometry:p.geometry,settings:p.baseSettings,laws:i.laws,loadFactors:i.loadFactors,iterationLimit:i.iterationLimit},{accelerationMmS2:i.settings.accelerationMmS2});
 const view=renderIsoCyclicBilinear(iso);assert.match(view,/data-iso-cyclic-law-row="0"/);assert.match(view,/data-iso-cyclic-law-field="k1" type="number" step="any" value=""/);assert.match(view,/data-iso-cyclic-add-law/);
 assert.deepEqual(iso,before);assert.ok(projected.omittedActions.some(a=>a.field==='settings.wind'));
 await verify(projected);
});

import './ui-iso3d-cyclic-c22-parity.gate.test.js';

import './contact-event-c26.gate.test.js';
import './contact-event-c27.gate.test.js';
