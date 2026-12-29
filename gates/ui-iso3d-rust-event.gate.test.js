import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {eventBenchmark,eventCases,eventOracle} from '../tests/fixtures/iso3d-event-analytical.mjs';
import {coupledEventCases} from '../tests/fixtures/iso3d-coupled-event.mjs';
import {checkCoupledEvent} from '../tests/fixtures/iso3d-coupled-event-checks.mjs';
import {prepareIsoRustModel} from '../pipetools/js/iso3d/isoRustCanonical.js';
import {solveIsoRustPrepared} from '../pipetools/js/iso3d/isoRustEngine.js';
import {projectIsoRustReference} from '../pipetools/js/iso3d/isoRustProjection.js';
import {prepareIsoRustReview} from '../pipetools/js/iso3d/isoRustRun.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
const wasm=readFileSync(new URL('../pipetools/vendor/rust-pipe-stress/wasm-pkg-seq/fea_kernel_rs_bg.wasm',import.meta.url));
const cfg={accelerationMmS2:[0,0,-9806.65]};
const near=(a,b,tol)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${a} vs ${b}, allowed ${tol}`);
const vector=(a,b,t)=>{assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i],t));};
function model(c){
  const {E,G,D,t,rho,fluid,ins,insrho,L,N}=eventBenchmark;
  const C=Math.cos(c.angle*Math.PI/180),S=Math.sin(c.angle*Math.PI/180);
  const p={unit:'mm',nodes:[],segments:[],history:{past:[],future:[]}};
  for(let i=0;i<=N;i++){
    const id='N'+i;p.nodes.push({id,x:L*1000*C*i/N,y:0,z:L*1000*S*i/N,restraint:i===0?'ANCHOR':'FREE'});
    if(i<N)p.segments.push({id:'P'+i,type:'PIPE',startNodeId:id,endNodeId:'N'+(i+1),diameter:D*1000,thickness:t*1000,material:'AUTHORED-EXPLICIT',meta:{
      modulusMPa:E/1e6,explicitModulusOverride:true,poisson:E/(2*G)-1,densityKgM3:rho,fluidDensityKgM3:fluid,insulationMm:ins*1000,insulationDensityKgM3:insrho}});
  }
  const r=applyNodeSupport(p,'N'+N,{preset:'REST',tangentAxis:'X',sourceSupportId:'AUTHORED-TIP',frictionCoefficient:c.mu,
    clearances:[{role:'rest',axis:'Z',neg:c.gapM*1000,pos:'free'}]});
  assert.ok(r.ok,r.error);return r.doc;
}
const prepare=c=>prepareIsoRustModel(model(c),cfg,'W');
async function event(c,options={}){
  const p=prepare(c);p.eventSchedule=options;
  const solved=await solveIsoRustPrepared(p,wasm);
  const {signed}=projectIsoRustReference(p,solved.result);
  return {p,solved,signed,tip:signed.supportRows.find(x=>x.id==='N'+eventBenchmark.N),
    root:signed.supportRows.find(x=>x.id==='N0'),u:signed.nodeRows.find(x=>x.id==='N'+eventBenchmark.N)};
}

for(const c of eventCases)test('critical analytical native event path: '+c.id,async()=>{
    const e=eventOracle(c),{p,solved,tip,root,u}=await event(c),receipt=solved.scheduleReceipt;
    const accepted=solved.result.caseHistory.filter(x=>x.accepted);
    assert.ok(['APPLIED','NO_OBSERVED_EVENTS'].includes(receipt.status),c.id+' '+(solved.warnings??[]).join(' '));
    if(receipt.status==='APPLIED')assert.deepEqual(solved.receipt.spec.referenceCase.loadFractions,accepted.map(x=>x.fraction));
    assert.deepEqual(receipt.acceptedFractions,accepted.map(x=>x.fraction));
    if(e.eventFraction>0&&e.eventFraction<1){
      const b=receipt.events.find(q=>q.observed.some(s=>s.from==='OPEN'));
      assert.ok(b,c.id+' first closure');
      near((b.fromFraction+b.toFraction)/2,e.eventFraction,2e-6);
      assert.ok(b.bracketWidth<=receipt.fractionTolerance);
    }
    // Force and root moment components are signed, with absolute 0.05 N / 0.05 N·m error targets.
    vector(tip.forceN,e.reactionN,.05);vector(root.forceN,e.rootForceN,.05);vector(root.momentNmm,e.rootMomentNmm,50);
    vector(u.displacementMm,e.displacementMm,.0001);near(p.massKg,e.massKg,1e-7);
    assert.ok(e.branch==='OPEN'?tip.status==='CONTACT_OPEN':e.branch==='SLIP'?tip.status==='SLIDING':tip.status===e.branch,c.id+' '+tip.status);
    assert.ok(accepted.every(x=>x.residual<=1e-6));
    assert.ok(solved.result.caseResults[0].equilibrium.forceRelative<=1e-6);
    console.log('Native event evidence',JSON.stringify({case:c.id,events:receipt.events.length,probes:receipt.probes,maxForceErrorN:Math.max(...tip.forceN.map((v,i)=>Math.abs(v-e.reactionN[i])))}));
});

test('critical: unchanged default native schedule; event-aligned actual first contact fixes >16 N history bias',async()=>{
  const c=eventCases.find(x=>x.angle===30&&x.mu===.2),e=eventOracle(c),p=prepare(c);
  const baseline=await solveIsoRustPrepared(p,wasm),before=projectIsoRustReference(p,baseline.result).signed.supportRows.find(r=>r.id==='N4');
  const {tip,solved}=await event(c);
  assert.equal(baseline.scheduleReceipt,undefined);
  assert.deepEqual(baseline.result.caseHistory.map(h=>h.fraction),[.125,.25,.375,.5,.625,.75,.875,1]);
  assert.ok(Math.abs(before.forceN[0]-e.reactionN[0])>16);
  near(tip.forceN[0],e.reactionN[0],.05);
  assert.equal(solved.receipt.engineeringQualified,false);
});

test('critical negative: exhausted event budget retains fully accepted original schedule and warns',async()=>{
  const c=eventCases[1],{solved}=await event(c,{maxProbeCalls:1});
  assert.equal(solved.scheduleReceipt.status,'NOT_APPLIED');assert.match(solved.warnings.join(' '),/budget exhausted/);
  assert.deepEqual(solved.scheduleReceipt.acceptedFractions,solved.scheduleReceipt.originalAcceptedFractions);
  assert.equal(solved.result.caseHistory.at(-1).fraction,1);
});

test('general: prior explicit schedule immutable and model/spec not mutated',async()=>{
  const p=prepare(eventCases[1]);p.spec.referenceCase.loadFractions=[.2,1];p.eventSchedule={};
  const before=structuredClone(p.spec),r=await solveIsoRustPrepared(p,wasm);
  assert.deepEqual(p.spec,before);assert.equal(r.scheduleReceipt.status,'NOT_APPLIED');
  assert.deepEqual(r.receipt.spec.referenceCase.loadFractions,[.2,1]);
});

test('general: optional schedule settings part of exact review digest and invalid controls warn with native output',async()=>{
  const doc=model(eventCases[1]),base={source:'LIVE',formula:'W',engine:'RUST'};
  const a=await prepareIsoRustReview(doc,cfg,base),b=await prepareIsoRustReview(doc,cfg,{...base,scheduleMode:'EVENT_ALIGNED',fractionTolerance:1e-6});
  const c=await prepareIsoRustReview(doc,cfg,{...base,scheduleMode:'EVENT_ALIGNED',fractionTolerance:1e-7});
  assert.notEqual(a.key,b.key);assert.notEqual(b.key,c.key);
  const {solved}=await event(eventCases[1],{fractionTolerance:0});
  assert.equal(solved.scheduleReceipt.status,'NOT_APPLIED');assert.match(solved.warnings.join(' '),/outside supported/);
});

function coupledModel(c){
 const {E,G,D,t,rho,fluid,ins,insrho,L,N}=eventBenchmark,C=Math.cos(c.angle*Math.PI/180),S=Math.sin(c.angle*Math.PI/180);
 let p={unit:'mm',nodes:[],segments:[],history:{past:[],future:[]}};
 for(let i=0;i<=N;i++){
  p.nodes.push({id:'N'+i,x:L*1000*C*i/N,y:0,z:L*1000*S*i/N,restraint:i===0?'ANCHOR':'FREE',...(c.hanger?.node===i?{meta:{loads:{z:c.hanger.forceN},hangerPreloadEvidence:"AUTHORED INDEPENDENT COUPLED W+H FIXTURE"}}:{})});
  if(i<N)p.segments.push({id:'P'+i,type:'PIPE',startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:D*1000,thickness:t*1000,material:'AUTHORED-EXPLICIT',meta:{modulusMPa:E/1e6,explicitModulusOverride:true,poisson:E/(2*G)-1,densityKgM3:rho,fluidDensityKgM3:fluid,insulationMm:ins*1000,insulationDensityKgM3:insrho}});
 }
 for(const c0 of c.contacts){
  const r=applyNodeSupport(p,'N'+c0.node,{preset:'REST',tangentAxis:'X',sourceSupportId:'AUTHORED-'+c0.node,frictionCoefficient:c0.mu,clearances:[{role:'rest',axis:'Z',neg:c0.gapM*1000,pos:'free'}]});
  assert.ok(r.ok,r.error);p=r.doc;
 }
 return p;
}
async function coupledSolve(c,options={}){
 const p=prepareIsoRustModel(coupledModel(c),{accelerationMmS2:[0,0,-9806.65]},c.hanger?'W+H':'W');
 const before=structuredClone(p.spec);
 if(options!==null)p.eventSchedule=options;
 const r=await solveIsoRustPrepared(p,wasm),{signed}=projectIsoRustReference(p,r.result);
 assert.deepEqual(p.spec,before);return {p,r,signed};
}

for(const c of coupledEventCases)test('C19 coupled signed analytical '+c.id,async()=>{
 const {p,r,signed}=await coupledSolve(c),root=signed.supportRows.find(v=>v.id==='N0');
 const supports=c.contacts.map(q=>{const id='N'+q.node,actual=signed.supportRows.find(v=>v.id===id),node=signed.nodeRows.find(v=>v.id===id);
  return {node:q.node,reactionN:actual.forceN,displacementMm:node.displacementMm,status:actual.status};});
 const evidence=checkCoupledEvent(c,{spec:r.receipt.spec,result:r.result,scheduleReceipt:r.scheduleReceipt,supports,
  rootForceN:root.forceN,rootMomentNmm:root.momentNmm,massKg:p.massKg,warnings:r.warnings});
 console.log('C19 independent PTS coupled evidence',JSON.stringify(evidence));
});
test('C19 critical: original same-endpoint path misses the independently verified actual interior lift-off history',async()=>{
 const c=coupledEventCases.find(x=>x.id==='WH-hidden-horizontal'),before=await coupledSolve(c,null),after=await coupledSolve(c);
 const support=before.p.spec.supports.findIndex(q=>q.kind==='normal_constraint'&&q.nodeIndex===2);
 assert.equal(before.r.scheduleReceipt,undefined);
 assert.ok(before.r.result.caseHistory.filter(h=>h.accepted).every(h=>h.exactContacts.find(q=>q.supportIndex===support).status==='OPEN'));
 const witness=after.r.scheduleReceipt.audit.sameEndpointWitnesses.find(w=>w.supportIndex===support);
 assert.ok(witness&&witness.acceptedInteriorModes.some(w=>w.status==='STICK'));
});
test('C19 general: bounded partial multi-contact audit retains exact accepted native path and warns',async()=>{
 const c=coupledEventCases.find(x=>x.id==='WH-hidden-horizontal'),base=await coupledSolve(c,null);
 for(const maxProbeCalls of [1,16]){
  const {r}=await coupledSolve(c,{maxProbeCalls}),s=r.scheduleReceipt;
  assert.ok(s.probes<=maxProbeCalls);assert.match(r.warnings.join(' '),/budget exhausted/);
  assert.equal(s.status,maxProbeCalls===1?'NOT_APPLIED':'PARTIAL');
  assert.deepEqual(s.acceptedFractions,r.result.caseHistory.filter(h=>h.accepted).map(h=>h.fraction));
  assert.equal(s.acceptedFractions.at(-1),1);
  if(maxProbeCalls===1)assert.deepEqual(s.acceptedFractions,base.r.result.caseHistory.filter(h=>h.accepted).map(h=>h.fraction));
  else assert.deepEqual(s.acceptedFractions,r.receipt.spec.referenceCase.loadFractions);
 }
});
test('C19 general: reviewed multi-contact explicit prior schedule is never expanded or mutated',async()=>{
 const c=coupledEventCases[0],p=prepareIsoRustModel(coupledModel(c),cfg,'W');p.spec.referenceCase.loadFractions=[.2,.5,1];p.eventSchedule={};
 const before=structuredClone(p.spec),r=await solveIsoRustPrepared(p,wasm);
 assert.deepEqual(p.spec,before);assert.equal(r.scheduleReceipt.status,'NOT_APPLIED');assert.equal(r.scheduleReceipt.audit.status,'NOT_RUN');
 assert.equal(r.scheduleReceipt.probes,0);assert.deepEqual(r.receipt.spec.referenceCase.loadFractions,[.2,.5,1]);
});

import {registerSeatConvergenceTests} from '../tests/fixtures/iso3d-seat-convergence-checks.mjs';
import {planEventAlignedPath} from '../pipetools/js/iso3d/isoRustEventSchedule.js';
import {solvePipeStressWasmCandidate} from '../pipetools/vendor/rust-pipe-stress/pipeStressWasmCandidate.js';
registerSeatConvergenceTests({planEventAlignedPath,solve:async spec=>{
  const init=(await import('../pipetools/vendor/rust-pipe-stress/wasm-pkg-seq/fea_kernel_rs.js')).default;
  await init({module_or_path:wasm});return solvePipeStressWasmCandidate(spec);
}});
