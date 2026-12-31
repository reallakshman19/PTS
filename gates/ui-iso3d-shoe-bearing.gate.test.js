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
});
