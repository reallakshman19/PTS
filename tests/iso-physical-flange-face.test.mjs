import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createEmptyIsoDoc,extricateRouteFromNode,undoIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {planIsoValveFlange} from '../src/iso3d/isoValveFlangePlacement.js';
import {evaluateIsoPlacement} from '../pipetools/js/iso3d/isoPlacementPlan.js';
import {isoInlineMarkSvg} from '../pipetools/js/iso3d/isoInlineMarks.js';
import {fromIsoUxmlXml,toIsoUxmlXml,toIsoPipingAdapterUxmlXml,parseIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';
import {isoComponentSection} from '../src/iso3d/isoRouteEdits.js';
const row={id:'WN-CONTROL',componentType:'FLANGE',subtype:'WN',classRating:'600',facing:'RF',odMm:273.05,wallMm:15.09,faceToFaceMm:152};
const defaults={diameter:273.05,thickness:15.09,material:'Carbon Steel',schedule:'80',process:{}};
const xyz=n=>[n.x,n.y,n.z],flange=d=>d.segments.find(s=>s.type==='FLANGE');
const base=axis=>{
 const d=createEmptyIsoDoc();d.activeDefaults=structuredClone(defaults);
 const v=extricateRouteFromNode(d,{axis,lengthMm:787,type:'VALVE'});v.segments[0].meta={...v.segments[0].meta,classRating:'600',facing:'RF',endType:'FLANGED'};return v;
};
const fit=(d,nodeId='N2')=>evaluateIsoPlacement({doc:d,catalog:{pipeRows:[]}},{kind:'valveFlange',type:'FLANGE',nodeId,row});
const face=(doc,s)=>doc.nodes.find(n=>n.id===s.meta.flangeMatingNodeId);
const graphicModule=new URL('../pipetools/js/iso3d/isoSourceGraphic.js',import.meta.url);
// B's professional source graphics verify provenance against the whole document;
// A has the simpler known-endpoint renderer. Exercise each actual render entrypoint.
const sourceGraphic=existsSync(graphicModule)?(await import(graphicModule.href)).isoSourceGraphic:null;
const graphic=(s,doc)=>isoInlineMarkSvg(s,{x:0,y:0},{x:100,y:0},7,'#38bdf8',undefined,undefined,doc&&sourceGraphic?sourceGraphic(doc,s):undefined);
const rawRole=(d,s)=>parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(d)).components.find(c=>c.id===s.id).rawAttributes.flangeMatingFace;

test('C3 physically selected open valve face survives positive and negative routes and explicit WN role',()=>{
 for(const axis of ['+X','-X']){
  const d=base(axis),sign=axis==='-X'?-1:1,r=fit(d);assert.ok(r.ok,r.error);
  const s=flange(r.doc);assert.equal(s.meta.flangeMatingNodeId,'N2');
  assert.deepEqual(xyz(face(r.doc,s)),[sign*787,0,0]);assert.deepEqual(xyz(r.doc.nodes.at(-1)),[sign*939,0,0]);
  assert.equal(rawRole(r.doc,s),'EP1');
  assert.match(graphic(s),/data-iso-flange-face="start"/);
 }
});
test('C4 selected occupied valve face uses exact EP role after opposite pipe direction; far node unchanged',()=>{
 for(const reverse of [false,true]){
  const initial=extricateRouteFromNode(base('+X'),{axis:'+X',lengthMm:600});
  if(reverse){const s=initial.segments[1];[s.startNodeId,s.endNodeId]=[s.endNodeId,s.startNodeId];}
  const r=fit(initial);assert.ok(r.ok,r.error);const s=flange(r.doc);
  assert.equal(s.meta.flangeMatingNodeId,'N2');
  assert.equal(rawRole(r.doc,s),reverse?'EP2':'EP1');
  assert.deepEqual(xyz(r.doc.nodes.find(n=>n.id==='N3')),[1387,0,0]);
  assert.match(graphic(s),reverse?/data-iso-flange-face="end"/:/data-iso-flange-face="start"/);
 }
});
test('C5 standalone and stale flange orientation stay unset; component conversion clears role',()=>{
 let d=createEmptyIsoDoc();d.activeDefaults=structuredClone(defaults);
 d=extricateRouteFromNode(d,{axis:'+X',lengthMm:152});
 const fitted=evaluateIsoPlacement({doc:d,catalog:{pipeRows:[]}},{kind:'inline',type:'FLANGE',segmentId:'S1',snap:'centre',row});
 assert.ok(fitted.ok,fitted.error);const s=flange(fitted.doc);
 assert.equal(s.meta.flangeMatingNodeId,undefined);assert.equal(rawRole(fitted.doc,s),undefined);
 assert.match(graphic(s),/data-iso-flange-face="unset"/);
 s.meta.flangeMatingNodeId='not-an-endpoint';assert.equal(rawRole(fitted.doc,s),undefined);
 assert.match(graphic(s),/data-iso-flange-face="unset"/);
 assert.equal(isoComponentSection(s,'PIPE').meta.flangeMatingNodeId,undefined);
});
test('C6 native and external UXML authored role roundtrip without a substituted endpoint',()=>{
 const r=fit(base('-X'));assert.ok(r.ok,r.error);const d=r.doc,s=flange(d);
 const native=fromIsoUxmlXml(toIsoUxmlXml(d));assert.deepEqual(native.nodes,d.nodes);assert.deepEqual(native.segments,d.segments);
 const external=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(d)),s2=flange(external);
 assert.deepEqual(xyz(face(external,s2)),[-787,0,0]);assert.equal(s2.meta.facing,'RF');
 assert.equal(s2.meta.flangeMatingBasis,'source');assert.match(graphic(s2,external),/data-iso-flange-face="start"/);
 assert.equal(parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(external)).components.find(c=>c.type==='FLANGE').rawAttributes.flangeMatingFace,'EP1');
});
test('G1 valve-flange preview is immutable, undo returns exact engineering records and duplicate face rejects',()=>{
 const d=base('+X');const snapshot=JSON.stringify(d),r=planIsoValveFlange(d,'N2',152,row);
 assert.ok(r.doc);assert.equal(JSON.stringify(d),snapshot);
 assert.deepEqual(undoIsoDoc(r.doc).nodes,d.nodes);assert.deepEqual(undoIsoDoc(r.doc).segments,d.segments);
 assert.equal(planIsoValveFlange(r.doc,'N2',152,row).ok,false);
});
test('G2 WT01 explicit source mating roles map to the correct physical gasket endpoints, preserved source graph',()=>{
 const text=readFileSync('pipetools/data/samples/WT01_C2.uxml','utf8'),original=parseIsoUxmlGraph(text),d=fromIsoUxmlXml(text);
 const all=d.segments.filter(s=>s.type==='FLANGE');
 assert.deepEqual(all.map(s=>[s.id,s.meta.flangeMatingNodeId,xyz(face(d,s))]),[['S17','N20',[850.8,0,1000]],['S21','N23',[1149.2,0,1000]]]);
 const exchange=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(d));for(const k of ['components','anchors','ports','segments','supports'])assert.deepEqual(exchange[k],original[k]);
});
