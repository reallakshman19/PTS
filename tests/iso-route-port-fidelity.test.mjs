import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { extricateRouteToPoint } from '../src/iso3d/isoDraftingCoords.js';
import { toIsoUxmlXml, fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { applyNodeSupport } from '../src/iso3d/isoProcessAndSupportModel.js';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';

// Frozen independent geometry expectations (mm) before observing candidate results.
const oracle = {
  C1:{target:[-1000,0,0],od:114.3,wall:6.02,schedule:'40'},
  C2:{target:[620,0,0],od:60.3,wall:3.91,schedule:null},
  C3:{missingWall:{od:60.3,wall:null},missingBoth:{od:null,wall:null}},
};
const defaults = {
  diameter:114.3, thickness:6.02, material:'Explicit-Control-Material', schedule:'40', catalogRowId:'P-CONTROL',
  process:{tOperate:-15,tInstall:0,internalMPa:1.2,externalMPa:0,service:'CONTROL SERVICE',fluidDensityKgM3:997,
    insulationMm:25,insulationDensityKgM3:120,corrosionMm:0,millTolerance:12.5,densityKgM3:7850,
    allowableMPa:138,qualityFactor:.95,weldStrengthFactor:.9,coefficientY:.4,source:'CONTROL',
    codeEdition:'2024',sourceLineRef:'LINE-CONTROL',lineNo:'CONTROL',coldAllowableMPa:130,hotAllowableMPa:125},
};
const blank = () => ({ ...createEmptyIsoDoc(),activeDefaults: structuredClone(defaults) });
function reducer(){
  const pipe = extricateRouteFromNode(blank(), { axis:'+X', lengthMm:120 });
  const { doc,ok,error } = evaluateIsoPlacement({doc:pipe,catalog:{pipeRows:[]}},
    { kind:'inline',type:'REDUCER',segmentId:'S1',snap:'centre',
      row:{id:'R1',componentType:'REDUCER',odMm:114.3,wallMm:6.02,outletOdMm:60.3,outletWallMm:3.91,overallLengthMm:120,schedule:'40'} });
  assert.equal(ok,true,error);
  assert.equal(doc.segments.length,1);
  assert.equal(doc.segments[0].type,'REDUCER');
  assert.deepEqual(doc.nodes.map(n=>[n.id,n.x,n.y,n.z]),[['N1',0,0,0],['N2',120,0,0]]);
  return doc;
}
const physical = s => ({od:s.diameter,wall:s.thickness,schedule:s.meta.schedule??null});
const expectSection=(s,e)=>assert.deepEqual(physical(s),{od:e.od,wall:e.wall,schedule:e.schedule});
const axis=(doc,node,dir,len)=>extricateRouteFromNode(doc,{fromNodeId:node,axis:dir,lengthMm:len});
const coord=(doc,node,pos)=>extricateRouteToPoint(doc,pos,{fromNodeId:node});
const nodeXYZ=d=>[d.nodes.at(-1).x,d.nodes.at(-1).y,d.nodes.at(-1).z];
const routes=(base,node,dir,len,pos)=>[axis(base,node,dir,len),coord(base,node,pos)];

test('C1 reducer inlet route inherits large-end OD and wall in both routing modes',()=>{
  const d=reducer();
  for(const r of routes(d,'N1','-X',1000,oracle.C1.target)){
    assert.deepEqual(nodeXYZ(r),oracle.C1.target);expectSection(r.segments.at(-1),oracle.C1);
    assert.deepEqual(r.segments[0],d.segments[0]);
  }
});
test('C2 reducer outlet route has smaller OD/wall but no inlet schedule/catalogue substitution',()=>{
  const d=reducer();
  for(const r of routes(d,'N2','+X',500,oracle.C2.target)){
    expectSection(r.segments.at(-1),oracle.C2);assert.deepEqual(nodeXYZ(r),oracle.C2.target);
    assert.equal(r.segments.at(-1).meta.catalogRowId,undefined);
    assert.deepEqual(r.segments[0],d.segments[0]);
  }
});
test('C3 uncertain reducer outlet remains uncertain; no invented inlet wall or OD',()=>{
  for(const removeOD of [false,true]){
    const d=reducer();delete d.segments[0].meta.outletWallMm;
    if(removeOD)delete d.segments[0].meta.outletOdMm;
    const expected=removeOD?oracle.C3.missingBoth:oracle.C3.missingWall;
    for(const r of routes(d,'N2','+X',500,oracle.C2.target)){
      const m=r.segments.at(-1);expectSection(m,{...expected,schedule:null});
      assert.equal(m.meta.sectionUnavailable,true);
      const reopened=fromIsoUxmlXml(toIsoUxmlXml(r)).segments.at(-1);
      assert.equal(reopened.thickness,null);
      assert.equal(reopened.meta.sectionUnavailable,true);
    }
  }
});
test('C4 explicit defaults retain complete section and process identity regardless of routing mode',()=>{
  const b=blank(),a=axis(b,'N1','+X',1000),c=coord(b,'N1',[1000,0,0]);
  assert.deepEqual(a.segments,c.segments);
  const m=c.segments[0].meta;assert.deepEqual(m.pipe,{od_mm:114.3,wall_mm:6.02});
  assert.equal(m.catalogRowId,'P-CONTROL');assert.equal(c.segments[0].material,defaults.material);
  for(const [k,v] of Object.entries(defaults.process))assert.deepEqual(m[k],v,k);
});
test('C5 existing-pipe route carries the full explicit engineering fields, including zero and negative inputs',()=>{
  const d=axis(blank(),'N1','+X',1000);
  const [a,c]=routes(d,'N2','+Y',800,[1000,800,0]);
  assert.deepEqual(a.segments,c.segments);
  for(const [k,v] of Object.entries(defaults.process))assert.deepEqual(c.segments.at(-1).meta[k],v,k);
  assert.equal(c.segments.at(-1).meta.catalogRowId,'P-CONTROL');
});
test('C6 explicit independent reducer outlet schedule survives routing; unknown material stays unknown',()=>{
  const d=reducer();
  d.segments[0].meta.outletSchedule='80';d.segments[0].material=null;
  for(const r of routes(d,'N2','+X',500,oracle.C2.target)){
    expectSection(r.segments.at(-1),{...oracle.C2,schedule:'80'});
    assert.equal(r.segments.at(-1).material,null);
  }
  assert.equal(axis(d,'N1','-X',1000).segments.at(-1).meta.schedule,'40');
});
test('G1 exact tie retains IDs, anchor, topology, and undo; invalid self tie rejected',()=>{
  let d=axis(blank(),'N1','+X',1000);d=axis(d,'N2','+Y',800);
  d=applyNodeSupport(d,'N1',{preset:'ANCHOR'}).doc;
  const tied=extricateRouteFromNode(d,{fromNodeId:'N3',connectToNodeId:'N1'});
  assert.deepEqual(tied.nodes,d.nodes);assert.equal(tied.nextNodeSeq,d.nextNodeSeq);
  assert.equal(tied.segments.at(-1).endNodeId,'N1');assert.equal(tied.nodes[0].restraint,'ANCHOR');
  assert.deepEqual(undoIsoDoc(tied).nodes,d.nodes);assert.deepEqual(undoIsoDoc(tied).segments,d.segments);
  assert.throws(()=>extricateRouteFromNode(d,{fromNodeId:'N1',connectToNodeId:'N1'}),/Invalid target/);
});
test('G2 known sections, material, connectivity and original source records survive native UXML',()=>{
  const d=reducer(),a=axis(d,'N1','-X',1000),b=coord(a,'N2',oracle.C2.target);
  const reopened=fromIsoUxmlXml(toIsoUxmlXml(b));
  assert.deepEqual(reopened.nodes,b.nodes);assert.deepEqual(reopened.segments,b.segments);
  expectSection(reopened.segments[1],oracle.C1);expectSection(reopened.segments[2],oracle.C2);
});
