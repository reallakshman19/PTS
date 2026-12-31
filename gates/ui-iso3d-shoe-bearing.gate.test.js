import assert from 'node:assert/strict';
import test from 'node:test';
import {createEmptyIsoDoc,extricateRouteFromNode} from '../src/iso3d/isoRouteModel.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {isoSupportIssues} from '../src/iso3d/isoSupportIssues.js';
import {fromIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoPipingAdapterUxmlXml} from "../src/iso3d/isoUxmlCodec.js";

test('a below-pipe shoe resists -Z, and a legacy named inverse direction requires explicit review',()=>{
 const doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000});
 const inputs={preset:'FRICTION_SHOE',gapMm:0,frictionCoefficient:.2,normalStiffnessNPerMm:1000,tangentialStiffnessNPerMm:1000};
 const a=applyNodeSupport(doc,'N2',inputs);assert.ok(a.ok);
 const contact=d=>d.nodes[1].meta.contacts[0];
 assert.deepEqual([contact(a.doc).axis,contact(a.doc).sign,contact(a.doc).gapMm,contact(a.doc).frictionCoefficient,contact(a.doc).normalStiffnessNPerMm,contact(a.doc).tangentialStiffnessNPerMm],['z',1,0,.2,1000,1000]);
 assert.deepEqual(isoSupportIssues(a.doc.nodes,[],true).blockers,[]);
 const old=structuredClone(a.doc);contact(old).sign=-1;const snapshot=structuredClone(old);
 assert.match(isoSupportIssues(old.nodes,[],true).blockers[0],/faces above the pipe/);assert.deepEqual(old,snapshot);
 const reapply=applyNodeSupport(old,'N2',inputs);assert.ok(reapply.ok);assert.deepEqual(contact(reapply.doc),contact(a.doc));
 const custom=structuredClone(old);delete custom.nodes[1].meta.isoSupport;
 assert.deepEqual(isoSupportIssues(custom.nodes,[],true).blockers,[]);assert.equal(contact(custom).sign,-1);
 const rest=applyNodeSupport(doc,'N2',{preset:'REST',gapMm:0,normalStiffnessNPerMm:1000});
 assert.equal(contact(rest.doc).sign,1);
});

test('standard authored shoe UXML imports +Z; conflicting legacy source direction remains held and preserved',()=>{
 const d=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000});
 const a=applyNodeSupport(d,'N2',{preset:'FRICTION_SHOE',gapMm:0,frictionCoefficient:.2,normalStiffnessNPerMm:1000}).doc;
 const g=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(a));
 const read=graph=>fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
 assert.equal(read(g).nodes.find(n=>n.meta?.contacts)?.meta.contacts[0].sign,1);
 const old=structuredClone(g);delete old.header.axes;old.supports[0].restraint.direction='X';
 const unreviewed=read(old);assert.ok(!unreviewed.nodes.some(n=>n.meta?.contacts?.length));
 assert.match(unreviewed.exchangeRestraintIssues[0],/Friction shoe source bearing direction/);
 assert.equal(unreviewed.sourceMap.graph.supports[0].restraint.direction,'X');
 const conflict=structuredClone(g);delete conflict.header.axes;const sup=conflict.supports[0];
 conflict.components.find(c=>c.id===sup.componentId).rawAttributes['PIPETOOLS-SUPPORT-PRESET']='FRICTION_SHOE';
 sup.restraint.direction='Z-';const held=read(conflict);
 assert.ok(!held.nodes.some(n=>n.meta?.contacts?.length));
 assert.match(held.exchangeRestraintIssues.join(' '),/Conflicting editor support marker/);
 assert.equal(held.sourceMap.graph.supports[0].restraint.direction,'Z-');
});

test('signed shoe and tangential stiffness exchange never silently rewrites the physical contact',async()=>{
 const {buildIsoExchange}=await import('../pipetools/js/iso3d/isoExchangeDownload.js');
 const doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000});
 const input={preset:'FRICTION_SHOE',gapMm:.25,frictionCoefficient:.2,normalStiffnessNPerMm:1000,tangentialStiffnessNPerMm:1200};
 const positive=applyNodeSupport(doc,'N2',input).doc;
 const contact=d=>d.nodes.find(n=>n.meta?.contacts?.length).meta.contacts[0];
 const nativeOrAdapter=buildIsoExchange(positive);assert.equal(nativeOrAdapter.project,undefined);
 const graph=parseIsoUxmlGraph(nativeOrAdapter.xml);assert.equal(graph.supports[0].restraint.tangentialStiffnessNPerMm,1200);
 assert.deepEqual(contact(fromIsoUxmlXml(nativeOrAdapter.xml)),contact(positive));
 for(const named of [true,false]){
  const inverse=structuredClone(positive);contact(inverse).sign=-1;
  if(!named)delete inverse.nodes[1].meta.isoSupport;
  const snapshot=structuredClone(inverse);
  assert.throws(()=>toIsoPipingAdapterUxmlXml(inverse),/UXML_CONTACT_UNSUPPORTED/);
  const saved=buildIsoExchange(inverse);assert.equal(saved.project,true);
  assert.match(saved.warning,/native Iso Draw review project.*Signed bearing and contact stiffness are preserved/);
  assert.equal(parseIsoUxmlGraph(saved.xml).adapter.kind,'ISO3D_ROUNDTRIP_ADAPTER');
  const reopened=fromIsoUxmlXml(saved.xml);assert.deepEqual(contact(reopened),contact(inverse));assert.deepEqual(inverse,snapshot);
  const blockers=isoSupportIssues(reopened.nodes,[],true).blockers;
  if(named)assert.match(blockers.join(' '),/faces above the pipe/);else assert.deepEqual(blockers,[]);
 }
 const invalid=structuredClone(graph);invalid.supports[0].restraint.tangentialStiffnessNPerMm=-1;
 const unreviewed=fromIsoUxmlXml(serializeIsoUxmlGraph(invalid));
 assert.ok(!unreviewed.nodes.some(n=>n.meta?.contacts?.length));assert.match(unreviewed.exchangeRestraintIssues.join(' '),/tangential stiffness/);
 assert.equal(unreviewed.sourceMap.graph.supports[0].restraint.tangentialStiffnessNPerMm,-1);
 delete graph.supports[0].restraint.tangentialStiffnessNPerMm;
 assert.equal(contact(fromIsoUxmlXml(serializeIsoUxmlGraph(graph))).tangentialStiffnessNPerMm,undefined);
});
