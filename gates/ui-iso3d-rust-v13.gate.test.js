import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {prepareIsoRustModel} from '../pipetools/js/iso3d/isoRustCanonical.js';
import {solveIsoRustPrepared,loadIsoRustEngine,RUST_WASM_SHA256} from '../pipetools/js/iso3d/isoRustEngine.js';
import {projectIsoRustReference} from '../pipetools/js/iso3d/isoRustProjection.js';
import {compareIsoRustLegacy} from '../pipetools/js/iso3d/isoRustCompare.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {prepareIsoRustPrior,digestBytes,digestText} from '../pipetools/js/iso3d/isoRustPrior.js';
import {canonicalPriorEvidenceJson} from '../pipetools/vendor/rust-pipe-stress/pipeStressPriorEvidence.js';
import {createInitialIso3dState} from '../pipetools/js/iso3d/state.js';
import {engineeringRows} from '../pipetools/js/iso3d/isoEngineeringRows.js';
import {rustOptions,rustReady} from '../pipetools/js/iso3d/isoRustOptions.js';
const base=new URL('../pipetools/vendor/rust-pipe-stress/',import.meta.url),read=p=>readFileSync(new URL(p,base));
const wasm=read('wasm-pkg-seq/fea_kernel_rs_bg.wasm'),hash=b=>createHash('sha256').update(b).digest('hex');
const cfg={accelerationMmS2:[0,0,-9806.65]};
const doc=()=>({unit:'mm',nodes:[{id:'N1',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N2',x:1000,y:0,z:0,restraint:'FREE'}],
 segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:114.3,thickness:6,material:'A106 Gr B',meta:{modulusMPa:200000,explicitModulusOverride:true,poisson:.3,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}],history:{past:[],future:[]}});
const near=(got,expected,tol=1e-8)=>assert.ok(Math.abs(got-expected)<=tol,`${got} != ${expected}`);
test('independent pinned runtime and source closure bytes, no default switch',async()=>{
 const m=JSON.parse(read('manifest.json'));
 assert.equal(m.wasmSha256,RUST_WASM_SHA256);
 for(const [file,info] of Object.entries(m.files))assert.equal(hash(read(file)),info.localSha256,file);
 for(const [file,sha] of Object.entries(m.sourceFiles))assert.equal(hash(read(file)),sha,file);
 assert.equal(hash(read('LICENSE-GPL-3.0.txt')),m.licenseSha256);
 assert.equal(rustOptions(createInitialIso3dState()).engine,'EXISTING');assert.equal(rustReady(createInitialIso3dState()),false);
 const bad=Buffer.from(wasm);bad[100]^=1;await assert.rejects(loadIsoRustEngine(bad),/digest mismatch/);
});
test('actual DD WASM cantilever + signed physical hand check and same cold legacy comparison',async()=>{
 const d=doc(),before=JSON.stringify(d),p=prepareIsoRustModel(d,cfg,'W'),r=await solveIsoRustPrepared(p,wasm),{projected,signed}=projectIsoRustReference(p,r.result);
 const D=.1143,t=.006,d0=D-2*t,A=Math.PI/4*(D*D-d0*d0),I=Math.PI/64*(D**4-d0**4),EI=200e9*I,w=A*7850*9.80665;
 near(p.massKg,A*7850);near(projected.nodeDisplacements.N2[2],-w*1000/(8*EI));
 near(projected.nodeReactions.N1[2],w);near(projected.nodeReactions.N1[4],-w/2*1000);
 near(projected.elementStresses.S1.stressMPa,w*D/(4*I)*1e-6);
 assert.equal(r.result.passesB313,null);assert.equal(projected.maxRatio,null);assert.equal(r.receipt.engineeringQualified,false);
 assert.ok(r.result.caseResults[0].equilibrium.forceRelative<=1e-6);
 const compare=await compareIsoRustLegacy(p,r.result,signed);
 assert.equal(compare.status,'NUMERICAL_COMPARISON');for(const key of ['displ','force','moment','stress'])assert.equal(compare[key].passes,true,key);
 assert.equal(JSON.stringify(d),before);
});
test('native signed REST, guide and stop clearances preserved; friction exact, nonzero gap, no hidden repairs',async()=>{
 const d=doc();
 const a=applyNodeSupport(d,'N2',{preset:'REST_GUIDE_STOP',tangentAxis:'X',sourceSupportId:'TEST-REST',frictionCoefficient:.3,
 clearances:[{role:'rest',axis:'Z',neg:.01,pos:'free'},{role:'guide',axis:'Y',neg:2.5,pos:3},{role:'stop',axis:'X',neg:.5,pos:'free'}],sideFriction:{guide:.2,stop:.1}});
 assert.equal(a.ok,true,a.error);
 const p=prepareIsoRustModel(a.doc,cfg,'W'),q=p.spec.supports.filter(s=>s.kind==='normal_constraint');
 assert.equal(q.length,4);
 assert.match(p.warnings.join(' '),/Positive-clearance friction.*load-history dependent/);
 assert.equal(prepareIsoRustModel(doc(),cfg,'W').warnings.length,0);
 assert.deepEqual(q.map(s=>[s.direction,s.gapM,s.frictionMu]),[[[0,1,0],.00001,.3],[[0,0,-1],.0025,.2],[[0,0,1],.003,.2],[[1,0,0],.0005,.1]]);
 const r=await solveIsoRustPrepared(p,wasm),out=projectIsoRustReference(p,r.result);
 assert.ok(out.projected.nodeReactions.N2[2]>0);near(out.projected.nodeDisplacements.N2[2],-.01,1e-6);
 assert.throws(()=>prepareIsoRustModel(a.doc,{...cfg,contactFriction:false},'W'),/source friction disabled/);
 assert.throws(()=>prepareIsoRustModel(a.doc,{...cfg,contactSustainedFriction:false},'W'),/source friction disabled/);
 const overlap=structuredClone(a.doc);overlap.nodes[1].meta.sketcherSupport.restraint={z:true};
 assert.throws(()=>prepareIsoRustModel(overlap,cfg,'W'),/hard translational DOF/);
 const shoe=applyNodeSupport(d,'N2',{preset:'FRICTION_SHOE',frictionCoefficient:.3,gapMm:.1,normalStiffnessNPerMm:50000});
 assert.equal(shoe.ok,true);assert.throws(()=>prepareIsoRustModel(shoe.doc,cfg,'W'),/positive friction with finite normal stiffness/);
});
test('unsupported loads/material/scope, unknown source gap and zero-length hard HOLD',()=>{
 assert.throws(()=>prepareIsoRustModel(doc(),cfg,'OPE'),/choose explicit W or W\+H/);
 const missing=doc();delete missing.segments[0].meta.poisson;assert.throws(()=>prepareIsoRustModel(missing,cfg,'W'),/Poisson ratio/);
 const load=doc();load.nodes[1].meta={loads:{x:20}};assert.throws(()=>prepareIsoRustModel(load,cfg,'W'),/only explicitly positive upward H/);
 const movement=doc();movement.nodes[1].meta={movement:{z:.5}};assert.throws(()=>prepareIsoRustModel(movement,cfg,'W'),/imposed movement/);
 const gap=doc();gap.nodes[1].meta={isoSupport:{preset:'REST',unconfirmedGaps:[{role:'rest'}]}};assert.throws(()=>prepareIsoRustModel(gap,cfg,'W'),/gap.*unresolved|clearances/);
 const eccentric=doc();eccentric.segments[0].type='REDUCER';Object.assign(eccentric.segments[0].meta,{outletOdMm:88.9,outletWallMm:5,subtype:'ECCENTRIC'});assert.throws(()=>prepareIsoRustModel(eccentric,cfg,'W'),/concentric/);
 const offset=doc();offset.segments[0].meta.rigidEndOffsetsMm={start:10};assert.throws(()=>prepareIsoRustModel(offset,cfg,'W'),/unsupported/);
 assert.throws(()=>prepareIsoRustModel(doc(),{...cfg,componentFactors:{PIPE:2}},'W'),/component stiffness factor/);
 const flex=doc();flex.segments[0].meta.bendingFlexibility=2;assert.throws(()=>prepareIsoRustModel(flex,cfg,'W'),/flexibility/);
 assert.throws(()=>prepareIsoRustModel(doc(),{...cfg,caseMechanicalFactor:.5},'W'),/factor 1/);
 const zero=doc();zero.nodes[1].x=0;assert.throws(()=>prepareIsoRustModel(zero,cfg,'W'),/length|coincident/i);
});
test('source custody, exact paired prior replay, source-only results and tamper refusal',async()=>{
 const input={geometry:{unit:'mm',nodes:doc().nodes,segments:doc().segments},baseSettings:{thermalEnabled:false,pressureMPa:0,linearSolver:'sparse',arcFormulation:'chord',arcMaxAngleDeg:5,accelerationMmS2:[0,0,-9806.65]}};
 const source=new TextEncoder().encode('Synthetic owner benchmark source bytes');
 const sourceSha256=await digestBytes(source),inputSha256=await digestText(canonicalPriorEvidenceJson(input));
 const e={sourceSha256,inputSha256,engineeringQualified:false,sourceRelease:'BLOCKED',input};
 const r={sourceSha256,inputSha256,engineeringQualified:false,sourceRelease:'BLOCKED',precisionManifestSha256:'1'.repeat(64),status:'REFERENCE_CALCULATED',lastConvergedStep:'W',
 trials:[{mechanicalFactor:1,pass:true,contactConverged:true,contactOK:true,dimensionedWrench:{passed:true},lawCount:0,lawPassed:0,yieldedLawIds:[]}]};
 r.resultSha256=await digestText(canonicalPriorEvidenceJson(r));
 const payload=Buffer.alloc(32).toString('base64')+'.'+Buffer.from(source).toString('base64');
 const files={cii:source,canonical:e,schedule:r,peer:structuredClone(r)};
 const prepared=await prepareIsoRustPrior(files,payload,false);
 const result=await solveIsoRustPrepared(prepared,wasm),p=projectIsoRustReference(prepared,result.result);
 assert.equal(p.projected.referenceOnly,true);assert.deepEqual(p.projected.nodeDisplacements,{});assert.equal(p.signed.nodeRows.length,2);
 await assert.rejects(prepareIsoRustPrior({...files,cii:new Uint8Array([1,2,3])},payload,false),/CII hash differs/);
 const tampered=structuredClone(files);tampered.canonical.input.geometry.nodes[1].x=999;
 await assert.rejects(prepareIsoRustPrior(tampered,payload,false),/canonical reviewed input digest/i);
 const peer=structuredClone(files);peer.peer.lastConvergedStep='different';
 await assert.rejects(prepareIsoRustPrior(peer,payload,false),/receipts must match/);
});

test('cold review blocker routes to existing Engineering Table exact object and field',()=>{
 const d=doc(),rustError='Rust cold reference HOLD · S1 · supply reviewed explicit or exact-source Poisson ratio';
 const state={doc:d,solverConfig:cfg,rustError,job:{status:'IDLE'}};
 const issue=engineeringRows(state,{doc:d,config:cfg},'AUTO').groups.Issues.rows.find(row=>row.id===rustError);
 assert.equal(issue.cells[0],'Blocked');assert.equal(issue.jump,'Members');assert.equal(issue.target,'S1');assert.equal(issue.field,'meta.poisson');
});
