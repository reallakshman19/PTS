import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {buildSampleZLoopDoc,createInitialIso3dState,serializeIso3dSession,restoreIso3dSession} from '../pipetools/js/iso3d/state.js';
import {compileIsoToGeometry} from '../src/iso3d/isoSolverReadiness.js';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {projectIsoCaseResults} from '../src/iso3d/isoCaseResultProjection.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {massForSegment} from '../src/iso3d/solvers/engine/props/sectionProps.js';
import {fromIsoUxmlXml,toIsoPipingAdapterUxmlXml,toIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';

const ATTR='PIPETOOLS-SOURCE-DENSITY-SCREENING';
const config={accelerationMmS2:[0,0,-9806.65]};
const sample=()=>buildSampleZLoopDoc().doc;
const exchange=doc=>fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(doc));
const native=doc=>fromIsoUxmlXml(toIsoUxmlXml(doc));
const frame=(solve,id)=>solve.raw.results.cases[id].frame.results;
const near=(a,b,abs=1e-6,rel=1e-7)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=abs+rel*Math.abs(b),`${a} vs ${b}`);
const memberLength=(doc,s)=>{
  if(s.meta.arc)return s.meta.bendRadiusMm*Math.abs(s.meta.arc.sweepRad);
  const a=doc.nodes.find(n=>n.id===s.startNodeId),b=doc.nodes.find(n=>n.id===s.endNodeId);
  return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
};
const fields=(doc,s)=>({dry:s.meta.massKgPerM,fluid:s.meta.fluidDensityKgM3,explicit:s.meta.massKg,screening:s.meta.sourceDensityScreening});
function massRows(doc,options={}){
  const {geometry,baseSettings}=compileIsoToGeometry(doc,{...config,...options});
  return geometry.segments.map(s=>({s,m:massForSegment(s,memberLength(doc,s),baseSettings)}));
}
const compiledMember=(doc,id,options={})=>{
  const {geometry,baseSettings}=compileIsoToGeometry(doc,{...config,...options});
  const s=geometry.segments.find(s=>s.id===id);
  return {s,m:massForSegment(s,1000,baseSettings)};
};

test('critical: real Z-loop piping-adapter maintains all five UI cases, signed support reactions and additional endpoints',()=>{
  const a=sample();
  // Case configuration is supplied identically; piping-adapter/v1 is geometry exchange, not a project save.
  a.caseInputs={OPE2:{enabled:true,tOperate:250,internalMPa:0.8}};
  const b=exchange(a); b.caseInputs=structuredClone(a.caseInputs);
  const before=runIsoSolver(a,'AUTO',config), after=runIsoSolver(b,'AUTO',config);
  const casesA=projectIsoCaseResults(before),casesB=projectIsoCaseResults(after);
  assert.deepEqual(Object.keys(casesA),['SUS','OPE1','OPE2','SUS2','EXP','EXP2','HYD']);
  for(const key of Object.keys(casesA)){
    const x=casesA[key],y=casesB[key];
    assert.ok(x.ok&&y.ok,key); assert.equal(y.status,x.status,key);
    for(const field of ['maxDispMm','maxStressMPa','maxRatio'])near(y[field],x[field]);
    for(const an of a.nodes){
      const bn=b.nodes.find(n=>Math.hypot(n.x-an.x,n.y-an.y,n.z-an.z)<1e-5);
      assert.ok(bn,`Missing physical node ${an.id}`);
      for(const field of ['nodeDisplacements','nodeReactions']){
        const av=x[field][an.id],bv=y[field][bn.id];
        if(!av){assert.equal(bv,undefined);continue;}
        assert.equal(bv?.length,av.length);
        av.forEach((v,i)=>near(bv[i],v,field==='nodeReactions'?.003:1e-6));
      }
    }
    if(before.raw.results.cases[key])near(frame(after,key).totalMassKg,frame(before,key).totalMassKg);
  }
});

test('critical: hand-integrated known rate and bore fluid mass plus signed vertical equilibrium',()=>{
  const a=sample();
  // Exact straight and circular-arc centreline geometry, no engine mass function in this reference.
  const dry=a.segments.reduce((kg,s)=>kg+(s.meta.massKgPerM??0)*memberLength(a,s)/1000,0);
  const fluid=a.segments.reduce((kg,s)=>kg+Math.PI/4*(s.diameter-2*s.thickness)**2*1e-6*memberLength(a,s)/1000*s.meta.fluidDensityKgM3,0);
  for(const d of [a,exchange(a)]){
    const sus=frame(runIsoSolver(d,'AUTO',config),'SUS');
    near(sus.totalMassKg,dry+fluid);
    near(sus.massProperties.knownDryComponentKg,dry);
    near(sus.massProperties.fluidKg,fluid);
    assert.equal(sus.massProperties.complete,false);
    assert.ok(sus.massProperties.rows.some(r=>r.unavailableDry===true));
    const force=Object.values(sus.nodeResults).reduce((sum,n)=>sum+n.reaction[2],0);
    near(force,(dry+fluid)*9.80665);
  }
});

test('critical negative fixture: generated source IDs, legacy missing marker and string marker do not grant dry density',()=>{
  const a=sample(),unknown=a.segments.find(s=>s.type==='PIPE'&&s.meta.massKgPerM==null);
  unknown.meta.sourceComponentId='unlinked-component-id';
  assert.equal(compiledMember(a,unknown.id).m.dryMassKnown,false);
  for(const malformed of [undefined,'true']){
    const g=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(a));
    for(const c of g.components)for(const attr of [c.rawAttributes,c.derived?.engineeringAttributes]){
      if(!attr||c.type==='SUPPORT')continue;
      if(malformed===undefined)delete attr[ATTR];else attr[ATTR]=malformed;
    }
    const d=fromIsoUxmlXml(serializeIsoUxmlGraph(g)), rows=massRows(d);
    assert.equal(rows.filter(({m})=>!m.dryMassKnown).length,3);
    assert.equal(rows.filter(({m})=>m.inputBasis.density.basis==='PROJECT_SCREENING').length,0);
    assert.ok(rows.every(({s})=>s.meta.sourceComponentId));
  }
});

test('critical: actual external WT01 source graph is eligible; the project switch controls estimate, explicit data wins',()=>{
  const d=fromIsoUxmlXml(fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
  const s=d.segments.find(s=>s.type==='PIPE'&&s.material==='A106-B');
  assert.ok(d.sourceMap.graph.components.some(c=>c.id===s.meta.sourceComponentId));
  // Deliberately remove the declared density in this negative engineering fixture only.
  delete s.meta.densityKgM3;delete s.meta.massKgPerM;delete s.meta.massKg;
  const before=structuredClone(d);
  const m=compiledMember(d,s.id).m;
  near(m.steelKg,Math.PI/4*(s.diameter**2-(s.diameter-2*s.thickness)**2)*1e-6*7850);
  assert.equal(m.inputBasis.density.basis,'PROJECT_SCREENING');
  assert.ok(m.inputIssues.includes('DRY_DENSITY_ASSUMED'));
  assert.equal(compiledMember(d,s.id,{isoMaterialMassScreening:false}).m.dryMassKnown,false);
  assert.deepEqual(d,before);
  s.meta.densityKgM3=7900;
  const explicit=compiledMember(d,s.id,{isoMaterialMassScreening:false}).m;
  assert.equal(explicit.inputBasis.density.value,7900);
  assert.equal(explicit.inputBasis.density.basis,'MEMBER');
});

test('critical: reconstructed elbows retain independent rate, explicit zero and unresolved source, not tangent-pipe mass',()=>{
  const a=sample(),elbows=a.segments.filter(s=>s.type==='ELBOW');
  // Deliberately attach known rates to both tangent pipes; unknown elbow must not inherit either.
  for(const s of a.segments.filter(s=>s.type==='PIPE'))s.meta.massKgPerM=57;
  delete elbows[0].meta.massKgPerM;
  Object.assign(elbows[0].meta,{massBasis:'UNAVAILABLE',dryMassUnavailable:true,fluidDensityKgM3:800});
  Object.assign(elbows[1].meta,{massKg:0,massBasis:'USER_OVERRIDE',massSource:'manual',fluidDensityKgM3:0,insulationMm:5,insulationDensityKgM3:30});
  const b=exchange(a),c=b.segments.filter(s=>s.type==='ELBOW');
  assert.equal(c.length,2);
  assert.equal(c[0].meta.massKgPerM,undefined);
  assert.equal(c[0].meta.dryMassUnavailable,true);
  assert.equal(c[0].meta.massBasis,'UNAVAILABLE');
  assert.equal(c[1].meta.massKg,0);
  assert.equal(c[1].meta.massSource,'manual');
  const rows=massRows(b).filter(({s})=>s.type==='ELBOW');
  assert.equal(rows[0].m.dryMassKnown,false);
  assert.equal(rows[1].m.dryMassKnown,true);
  near(rows[1].m.steelKg,0);
  assert.deepEqual(c.map(s=>fields(b,s)).map(({dry,fluid,explicit})=>[dry,fluid,explicit]),[[undefined,800,undefined],[undefined,0,0]]);
  near(rows[1].m.fluidKg,0);
  assert.ok(rows[1].m.insKg>0);
  near(frame(runIsoSolver(b,'AUTO',config),'SUS').totalMassKg,frame(runIsoSolver(a,'AUTO',config),'SUS').totalMassKg);
});

test('general: native save retains policy explicitly; settings persist across serialized project sessions',()=>{
  const a=sample(),s=a.segments.find(s=>s.type==='PIPE'&&s.meta.massKgPerM==null);
  s.meta.sourceDensityScreening=true;
  const incoming=exchange(a);
  const state=createInitialIso3dState(); state.doc=incoming;state.solverConfig.isoMaterialMassScreening=false;
  const restored=restoreIso3dSession(JSON.parse(JSON.stringify(serializeIso3dSession(state))));
  assert.equal(restored.solverConfig.isoMaterialMassScreening,false);
  const n=native(incoming), target=n.segments.find(s=>s.meta.sourceDensityScreening===true);
  assert.equal(target.meta.sourceDensityScreening,true);
  assert.equal(compiledMember(n,target.id,restored.solverConfig).m.dryMassKnown,false);
  assert.equal(compiledMember(n,target.id).m.inputBasis.density.basis,'PROJECT_SCREENING');
  assert.equal(compiledMember(n,target.id,{isoMaterialMassScreening:false}).m.dryMassKnown,false);
});

test('general: codec and solver leave input unchanged; invalid/unknown mass is never promoted to known zero',()=>{
  const a=sample(), before=structuredClone(a);
  const b=exchange(a);
  runIsoSolver(a,'AUTO',config);
  assert.deepEqual(a,before);
  const rows=massRows(b), unknown=rows.find(({m})=>!m.dryMassKnown);
  assert.ok(unknown.m.inputIssues.includes('DRY_DENSITY_UNKNOWN'));
  assert.equal(unknown.m.knownDryKg,0);
  assert.equal(unknown.m.inputBasis.density.value,null);
  assert.throws(()=>massForSegment({...unknown.s,meta:{...unknown.s.meta,massKg:-1}},1000,config),/Invalid mass basis/);
});

test('critical: edited real WT01 regeneration preserves unqualified fitting weights, applied mass and support labels',()=>{
  const source=fromIsoUxmlXml(fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
  const spring=applyNodeSupport(source,'N34',{preset:'SPRING',stiffnessNPerMm:2000,supportLabel:'S-06'});
  assert.ok(spring.ok,spring.error);
  const original=spring.doc.nodes.find(n=>n.id==='N33').meta.isoSupport;
  const gap=applyNodeSupport(spring.doc,'N33',{...original,unconfirmedGaps:[],clearances:
    original.clearances.map(r=>r.role==='guide'?{...r,neg:3,pos:3}:r)});
  assert.ok(gap.ok,gap.error);
  const a=gap.doc,b=exchange(a);
  assert.equal(a.segments.length,b.segments.length);
  assert.equal(a.nodes.length,b.nodes.length);
  const at=(d,n)=>d.nodes.find(q=>Math.hypot(q.x-n.x,q.y-n.y,q.z-n.z)<1e-6);
  const coords=(d,id)=>d.nodes.find(n=>n.id===id);
  const match=s=>{
    const l=coords(a,s.startNodeId),r=coords(a,s.endNodeId);
    const bl=at(b,l).id,br=at(b,r).id;
    return b.segments.find(t=>t.type===s.type&&((t.startNodeId===bl&&t.endNodeId===br)||(t.startNodeId===br&&t.endNodeId===bl)));
  };
  const unknown=a.segments.filter(s=>s.meta.weightKg!=null&&s.meta.massKg==null&&['VALVE','GASKET','FLANGE','OLET'].includes(s.type));
  assert.equal(unknown.length,7);
  for(const s of unknown){
    const reopened=match(s);assert.ok(reopened);
    assert.equal(reopened.meta.massKg,undefined);
    assert.equal(reopened.meta.weightKg,s.meta.weightKg);
  }
  for(const n of a.nodes.filter(n=>n.meta.isoSupport?.supportLabel)){
    assert.equal(at(b,n).meta.isoSupport.supportLabel,n.meta.isoSupport.supportLabel);
  }
  const stop=at(b,a.nodes.find(n=>n.restraint==='STOP_Y'));
  assert.equal(stop.meta.sketcherSupport.restraint.y,true);
  for(const data of [a,b])assert.equal(frame(runIsoSolver(data,'AUTO',config),'SUS').massProperties.complete,false);
  const x=runIsoSolver(a,'AUTO',config),y=runIsoSolver(b,'AUTO',config);
  for(const key of ['SUS','OPE1','EXP','HYD']){
    const p=projectIsoCaseResults(x)[key],q=projectIsoCaseResults(y)[key];
    assert.ok(p.ok&&q.ok,key);
    near(q.maxDispMm,p.maxDispMm);near(q.maxStressMPa,p.maxStressMPa);
    if(x.raw.results.cases[key])near(frame(y,key).totalMassKg,frame(x,key).totalMassKg);
    for(const n of a.nodes.filter(n=>p.nodeReactions[n.id])){
      const v=p.nodeReactions[n.id],w=q.nodeReactions[at(b,n).id];
      assert.ok(w,n.id);v.forEach((value,i)=>near(w[i],value,.01));
    }
  }
});
