import test from 'node:test';
import assert from 'node:assert/strict';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {resolveSupportClearances,defaultSupportClearances} from '../src/iso3d/isoSupportClearances.js';
import {toIsoUxmlXml,fromIsoUxmlXml,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
const doc=()=>({schema:'pipetools-iso3d-sketch/v1',unit:'mm',nodes:[{id:'N1',x:0,y:0,z:0,meta:{}},{id:'N2',x:2000,y:0,z:0,meta:{}}],segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:114.3,thickness:6,material:'Carbon Steel',meta:{}}]});
const apply=(preset,k,rows=defaultSupportClearances(preset,'X'))=>applyNodeSupport(doc(),'N2',{preset,tangentAxis:'X',clearances:rows,normalStiffnessNPerMm:k});
for(const [preset,axis,k] of [['GUIDE','y',2345],['STOP','x',3456]])test(preset+' explicit finite zero-clearance stiffness is bilateral, native roundtrip and canonical fallback safe',()=>{
 const r=apply(preset,k);assert.ok(r.ok);const n=r.doc.nodes[1],law=n.meta.contacts[0];
 assert.deepEqual([law.axis,law.sign,law.bilateral,law.gapMm,law.normalStiffnessNPerMm],[axis,1,true,0,k]);
 assert.equal(n.meta.sketcherSupport.restraint[axis],undefined);
 assert.deepEqual(fromIsoUxmlXml(toIsoUxmlXml(r.doc)).nodes[1].meta.contacts,n.meta.contacts);
 assert.throws(()=>toIsoPipingAdapterUxmlXml(r.doc),/UXML_CONTACT_UNSUPPORTED/);
});
test('asymmetric guide gaps retain both signed contacts and requested stiffness',()=>{
 const rows=[{role:'guide',axis:'Y',neg:2,pos:7}],r=apply('GUIDE',4567,rows);assert.ok(r.ok);
 assert.deepEqual(r.doc.nodes[1].meta.contacts.map(c=>[c.axis,c.sign,c.gapMm,c.normalStiffnessNPerMm]),[['y',1,2,4567],['y',-1,7,4567]]);
});
test('blank stiffness retains hard bilateral restraint, without an invented spring',()=>{
 const r=apply('GUIDE','');assert.ok(r.ok);assert.equal(r.doc.nodes[1].meta.sketcherSupport.restraint.y,true);assert.equal(r.doc.nodes[1].meta.contacts,undefined);
});
test('malformed or nonpositive explicit stiffness cannot overwrite the existing law',()=>{
 for(const x of [0,-1,'bad'])assert.equal(apply('STOP',x).ok,false);
});
test('mixed guide+stop shares specified k, with exact axes; source bearing-only stiffness stays bearing-only',()=>{
 const r=apply('GUIDE_STOP',987);assert.ok(r.ok);assert.deepEqual(r.doc.nodes[1].meta.contacts.map(c=>[c.axis,c.bilateral,c.normalStiffnessNPerMm]),[['y',true,987],['x',true,987]]);
 const rows=defaultSupportClearances('REST_GUIDE','X');
 if(rows.some(x=>x.role==='guide')){
  const q=resolveSupportClearances('REST_GUIDE','X',rows,{nodeId:'N2',mappedRestFriction:.1,normalStiffnessNPerMm:300});
  assert.ok(!q.error);assert.equal(q.contacts.find(c=>c.axis==='z').normalStiffnessNPerMm,300);assert.equal(q.restraint.y,true);
 }
});
test('unset side remains unset and does not acquire a fabricated contact',()=>{
 const r=apply('GUIDE',123,[{role:'guide',axis:'Y',neg:null,pos:'free'}]);assert.ok(r.ok);
 assert.equal(r.doc.nodes[1].meta.contacts,undefined);assert.equal(r.doc.nodes[1].meta.isoSupport.clearances[0].neg,null);
});

const shoeInput={preset:'FRICTION_SHOE',gapMm:7,frictionCoefficient:.2,normalStiffnessNPerMm:2200,tangentialStiffnessNPerMm:3100,reactionSign:-1};
const shoeLaw=d=>d.nodes[1].meta.contacts[0];
test('C17-1 explicit upper reaction edit retains its sign and both rates',()=>{
 const r=applyNodeSupport(doc(),'N2',shoeInput);assert(r.ok);assert.deepEqual([shoeLaw(r.doc).sign,shoeLaw(r.doc).gapMm,shoeLaw(r.doc).normalStiffnessNPerMm,shoeLaw(r.doc).tangentialStiffnessNPerMm],[-1,7,2200,3100]);
 const e=applyNodeSupport(r.doc,'N2',{...shoeInput,gapMm:8});assert.deepEqual(shoeLaw(e.doc),{...shoeLaw(r.doc),gapMm:8});
});
test('C17-2 positive direction change requires explicit sign; signed law native roundtrip',()=>{
 const a=applyNodeSupport(doc(),'N2',shoeInput).doc;
 const e=applyNodeSupport(a,'N2',{...shoeInput,reactionSign:'1'});assert.equal(shoeLaw(e.doc).sign,1);assert.equal(shoeLaw(a).sign,-1);
 assert.deepEqual(shoeLaw(fromIsoUxmlXml(toIsoUxmlXml(e.doc))),shoeLaw(e.doc));
});
test('C17-3 missing rates stay absent; exchange falls back to native warning rather than fabricating 50000',async()=>{
 const {buildIsoExchange}=await import('../pipetools/js/iso3d/isoExchangeDownload.js');
 for(const reactionSign of [1,-1]){
  const q=applyNodeSupport(doc(),'N2',{...shoeInput,reactionSign,normalStiffnessNPerMm:'',tangentialStiffnessNPerMm:''});assert(q.ok);
  assert.equal(shoeLaw(q.doc).normalStiffnessNPerMm,undefined);assert.equal(shoeLaw(q.doc).tangentialStiffnessNPerMm,undefined);
  const x=buildIsoExchange(q.doc);assert.equal(x.project,true);assert.match(x.warning,/Signed bearing and contact stiffness/);assert.deepEqual(shoeLaw(fromIsoUxmlXml(x.xml)),shoeLaw(q.doc));
 }
});
test('C17-4 reject nonpositive normal or tangential rates without mutation',()=>{
 const q=applyNodeSupport(doc(),'N2',shoeInput).doc,snapshot=structuredClone(q);
 for(const key of ['normalStiffnessNPerMm','tangentialStiffnessNPerMm'])for(const value of [-1,0,'bad'])assert.equal(applyNodeSupport(q,'N2',{...shoeInput,[key]:value}).ok,false);
 assert.deepEqual(q,snapshot);
});
test('C17-5 unknown or invalid sign cannot become +Z automatically',()=>{
 const q=applyNodeSupport(doc(),'N2',shoeInput).doc,snapshot=structuredClone(q);
 for(const reactionSign of [0,2,'',null,'X'])assert.equal(applyNodeSupport(q,'N2',{...shoeInput,reactionSign}).ok,false);assert.deepEqual(q,snapshot);
});
test('C17-G1 model geometry, support host and opaque metadata unaffected by sign edit',()=>{
 const d=doc();d.nodes[1].meta={sourceOpaque:{id:'SRC001',unknown:'keep'}};
 const q=applyNodeSupport(d,'N2',shoeInput).doc;
 assert.deepEqual(q.segments,d.segments);assert.deepEqual(q.nodes[0],d.nodes[0]);assert.deepEqual(q.nodes[1].meta.sourceOpaque,d.nodes[1].meta.sourceOpaque);
 assert.deepEqual(q.nodes[1].meta.contacts[0].nodeId,'N2');
});
test('C17-G2 fresh shoe retains existing explicit editor preset convention; no solver defaults changed',()=>{
 const q=applyNodeSupport(doc(),'N2',{preset:'FRICTION_SHOE'});assert(q.ok);assert.equal(shoeLaw(q.doc).sign,1);assert.equal(shoeLaw(q.doc).normalStiffnessNPerMm,50000);
});
