import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { extractExternalProcessMeta } from '../src/iso3d/isoUxmlAttrHelper.js';
import { toIsoUxmlXml, toIsoPipingAdapterUxmlXml, fromIsoUxmlXml, parseIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';
const source = readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const graph = parseIsoUxmlGraph(source);
const keys=['components','anchors','ports','segments','supports'];
const flanges=doc=>doc.segments.filter(s=>s.type==='FLANGE');
function authored(){
  const base=createEmptyIsoDoc();base.activeDefaults={diameter:273.05,thickness:9.27,material:'Explicit-Control',process:{}};
  const pipe=extricateRouteFromNode(base,{axis:'+Y',lengthMm:100});
  const row={id:'WN-CONTROL',componentType:'FLANGE',subtype:'WN',classRating:'150',facing:'RF',
    endType:'BUTTWELD',odMm:273.05,wallMm:9.27,overallLengthMm:100,faceToFaceMm:100};
  const out=evaluateIsoPlacement({doc:pipe,catalog:{pipeRows:[]}},{kind:'inline',type:'FLANGE',segmentId:'S1',snap:'centre',row});
  assert.equal(out.ok,true,out.error);
  return out.doc;
}
test('C7 WT01 WN explicit RF is mapped into working metadata; missing end type stays missing; source retained',()=>{
  const doc=fromIsoUxmlXml(source);assert.equal(flanges(doc).length,2);
  for(const s of flanges(doc)){
    const original=graph.components.find(c=>c.id===s.meta.sourceComponentId);
    assert.equal(original.rawAttributes.FACING,'RF');assert.equal(original.rawAttributes.ENDTYPE,'');
    assert.equal(s.meta.facing,'RF');assert.equal(s.meta.endType,undefined);
  }
  const restored=fromIsoUxmlXml(toIsoUxmlXml(doc));
  assert.deepEqual(flanges(restored),flanges(doc));
  const exchanged=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc));
  for(const k of keys)assert.deepEqual(exchanged[k],graph[k],k);
});
test('C8 explicit authored WN dimensions and facing/end type remain present in native and adapter records',()=>{
  const doc=authored(),s=flanges(doc)[0];assert.equal(s.meta.facing,'RF');assert.equal(s.meta.endType,'BUTTWELD');
  const native=fromIsoUxmlXml(toIsoUxmlXml(doc));
  assert.deepEqual(native.segments,doc.segments);
  const external=toIsoPipingAdapterUxmlXml(doc),g=parseIsoUxmlGraph(external),c=g.components[0];
  assert.equal(c.rawAttributes.FACING,'RF');assert.equal(c.rawAttributes.ENDTYPE,'BUTTWELD');
  assert.equal(c.normalized.facing,'RF');assert.equal(c.normalized.endType,'BUTTWELD');
  const reopened=flanges(fromIsoUxmlXml(external))[0];
  assert.equal(reopened.meta.facing,'RF');assert.equal(reopened.meta.endType,'BUTTWELD');
  assert.deepEqual(g.anchors.map(a=>a.point),[{x:0,y:0,z:0},{x:0,y:100,z:0}]);
});
test('C9 no inferred fitting default; explicit normalized values used only when raw fields absent',()=>{
  const doc=authored();delete doc.segments[0].meta.facing;delete doc.segments[0].meta.endType;
  const xml=toIsoPipingAdapterUxmlXml(doc),c=parseIsoUxmlGraph(xml).components[0];
  assert.equal(c.rawAttributes.FACING,undefined);assert.equal(c.rawAttributes.ENDTYPE,undefined);
  assert.equal(c.normalized.facing,'');assert.equal(c.normalized.endType,'');
  const reopened=flanges(fromIsoUxmlXml(xml))[0];assert.equal(reopened.meta.facing,undefined);assert.equal(reopened.meta.endType,undefined);
  const {meta}=extractExternalProcessMeta({rawAttributes:{FACING:'',ENDTYPE:''},normalized:{facing:'RTJ',endType:'SW'}});
  assert.equal(meta.facing,'RTJ');assert.equal(meta.endType,'SW');
});
test('C10 explicit raw source engineering values take precedence over derived normalized labels',()=>{
  const {meta}=extractExternalProcessMeta({rawAttributes:{FACING:'RF',ENDTYPE:'BUTTWELD'},normalized:{facing:'RTJ',endType:'SW'}});
  assert.equal(meta.facing,'RF');assert.equal(meta.endType,'BUTTWELD');
});
test('G3 WT01 flange mating ends remain independent gasket-facing coordinates and all source IDs intact',()=>{
  const doc=fromIsoUxmlXml(source);
  const map=new Map(doc.nodes.map(n=>[n.id,n]));
  for(const [id,face,xyz] of [['S17','N20',[850.8,0,1000]],['S21','N23',[1149.2,0,1000]]]){
    const seg=doc.segments.find(s=>s.id===id),n=map.get(face);
    assert.ok([seg.startNodeId,seg.endNodeId].includes(face));
    assert.deepEqual([n.x,n.y,n.z],xyz);
    assert.ok(doc.segments.some(s=>s.type==='GASKET'&&[s.startNodeId,s.endNodeId].includes(face)));
  }
  assert.equal(doc.nodes.length,40);assert.equal(doc.segments.length,39);
  assert.deepEqual(graph.supports,doc.sourceMap.graph.supports);
});
