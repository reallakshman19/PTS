import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {fromIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoUxmlXml,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {downloadIsoCaseProject,buildIsoExchange} from '../pipetools/js/iso3d/isoExchangeDownload.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {createEmptyIsoDoc,extricateRouteFromNode} from '../src/iso3d/isoRouteModel.js';
import {modelRestraint,DOF_KEYS} from '../src/iso3d/solvers/engine/frame/supportPresets.js';

const raw=fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const source=()=>parseIsoUxmlGraph(raw);
const load=()=>fromIsoUxmlXml(raw);
const keys=['components','anchors','ports','segments','supports'];
const counts=[36,69,55,32,11];
const warnings=[
 'AXES_NOT_STATED: read as Z up.',
 'S-05:SUPPORT: Additional restraint/gap retained in source, not applied in screening model.',
 'S-06:SUPPORT: Spring stiffness missing or invalid. Source retained; restraint not applied.'
];
// Native UXML uses JSON payloads: undefined is absent and signed zero is canonicalized.
const json=v=>JSON.parse(JSON.stringify(v));
const native=d=>{let xml;downloadIsoCaseProject({iso3d:{doc:d}},(name,bytes,mime)=>{
 assert.equal(name,'pipetools-iso-case-project.uxml.xml');assert.equal(mime,'application/xml');xml=bytes;
 });return fromIsoUxmlXml(xml);};
const byLabel=(d,label)=>d.nodes.find(n=>n.meta?.isoSupport?.supportLabel===label);
const dofs=n=>DOF_KEYS.map(k=>Boolean(modelRestraint(n)[k]));
const route=()=>extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:1000,type:'PIPE'});
test('IR01 C1 actual native command retains complete WT01 graph, provenance and current model',()=>{
 const d=load(),r=native(d);
 assert.equal(r.nodes.length,40);assert.equal(r.segments.length,39);
 assert.deepEqual(keys.map(k=>r.sourceMap.graph[k].length),counts);
 for(const k of keys)assert.deepEqual(r.sourceMap.graph[k],source()[k],k);
 assert.deepEqual(r.nodes,d.nodes);assert.deepEqual(r.segments,json(d.segments));
 assert.deepEqual(r.importWarnings,warnings);
 assert.deepEqual(r.sourceMap,json(d.sourceMap));
 assert.deepEqual(native(r).sourceMap,r.sourceMap);
});
test('IR01 C2 native archive does not overwrite current edits with original geometry',()=>{
 const d=native(load());d.nodes.find(n=>n.id==='N1').x=-186.45;
 const r=native(d);assert.equal(r.nodes.find(n=>n.id==='N1').x,-186.45);
 assert.equal(r.sourceMap.nodes.find(n=>n.id==='N1').x,0);
 const g=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(r)),s=source();
 assert.equal(g.segments[0].length,937.25);
 assert.equal(g.components.length,36);assert.equal(g.anchors.length,69);
 for(const k of ['ports','supports'])assert.deepEqual(g[k],s[k]);
 assert.equal(g.components.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(s.components[i])).length,1);
 assert.equal(g.anchors.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(s.anchors[i])).length,2);
});
test('IR01 C3 native archive preserves opaque original data including literal __proto__',()=>{
 const g=source();g.components[0].rawAttributes.IR_OPAQUE=JSON.parse('{"__proto__":{"opaque":"retained"},"custom":[null,0,"unknown & < >"]}');
 const d=fromIsoUxmlXml(serializeIsoUxmlGraph(g)), r=native(d);
 assert.deepEqual(r.sourceMap.graph.components[0].rawAttributes.IR_OPAQUE,g.components[0].rawAttributes.IR_OPAQUE);
 assert.deepEqual(parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(r)).components[0].rawAttributes.IR_OPAQUE,g.components[0].rawAttributes.IR_OPAQUE);
});
test('IR01 C4 native source review state preserves independent pending issue and map baseline',()=>{
 const d=load();d.sourceTopologyBaseline={nodes:structuredClone(d.sourceMap.nodes),segments:structuredClone(d.sourceMap.segments),anchors:{...d.sourceMap.anchors}};
 d.exchangeRestraintIssues=['UNRESOLVED_TEST: source retained'];d.restraintDecisions={UNRESOLVED_TEST:{action:'KEEP_SOURCE'}};
 d.topologyTolerances={elbows:0.01};
 const r=native(d);for(const k of ['sourceTopologyBaseline','exchangeRestraintIssues','restraintDecisions','topologyTolerances'])assert.deepEqual(r[k],json(d[k]),k);
});
test('IR01 C5 unknown archive version stays opaque and visible without replacing editable geometry',()=>{
 const d=load(),g=parseIsoUxmlGraph(toIsoUxmlXml(d));
 const a=g.adapter.isoDocState.sourceArchive;
 a.version='FUTURE_UNKNOWN';a.opaque={x:'retained'};
 const r=fromIsoUxmlXml(serializeIsoUxmlGraph(g));
 assert.equal(r.sourceMap,undefined);
 assert.deepEqual(r.nodes,d.nodes);assert.deepEqual(r.segments,json(d.segments));
 assert.match(r.importWarnings.join(' '),/source archive.*not applied/i);
 assert.deepEqual(native(r).unresolvedSourceArchive,a);
});
test('IR01 G1 plain native sketch retains no invented source map or warnings',()=>{
 const d=route(),r=native(d);assert.deepEqual(r.nodes,d.nodes);assert.deepEqual(r.segments,json(d.segments));
 assert.equal(r.sourceMap,undefined);assert.equal(r.importWarnings,undefined);
});
test('IR01 G2 parsed native archive is not aliased to current nodes or source snapshot',()=>{
 const r=native(load()),d=r.sourceMap.nodes[0].x;
 r.nodes[0].x+=25;assert.equal(r.sourceMap.nodes[0].x,d);
});
test('IR02 C1 source exchange retains all original records and exact warning identities twice',()=>{
 let d=load();
 for(let i=0;i<2;i++){
  const e=buildIsoExchange(d);assert.equal(e.project,undefined);assert.match(e.warning,/source.*warning/i);
  const g=parseIsoUxmlGraph(e.xml);for(const k of keys)assert.deepEqual(g[k],source()[k],k);
  d=fromIsoUxmlXml(e.xml);assert.deepEqual(d.importWarnings,warnings);
 }
});
test('IR02 C2 legacy STOP_Y and canonical STOP have identical signed-axis physical restraint',()=>{
 const d=load(),r=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(d)),a=byLabel(d,'S-04'),b=byLabel(r,'S-04');
 assert.deepEqual(dofs(a),[false,true,false,false,false,false]);
 assert.deepEqual(dofs(b),[false,true,false,false,false,false]);
 assert.equal(b.meta.isoSupport.tangentAxis,'Y');assert.equal(b.meta.isoSupport.tag,'STOP_Y');
 assert.equal(b.meta.contacts?.length??0,0);assert.equal(b.meta.springs,undefined);
});
test('IR02 C3 unconfirmed guide gap and absent spring are not manufactured',()=>{
 const d=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(load())),a=byLabel(d,'S-05'),b=d.nodes.find(n=>n.meta?.unresolvedSourceSpring);
 const gap=a.meta.isoSupport.clearances.find(r=>r.role==='guide');
 assert.equal(gap.neg,null);assert.equal(gap.pos,null);assert.equal(a.meta.isoSupport.unconfirmedGaps[0].mm,3);
 assert.equal(b.meta.springs,undefined);assert.equal(b.meta.unresolvedSourceSpring.stiffnessNPerMm,null);
 assert.ok(d.importWarnings.includes(warnings[1]));assert.ok(d.importWarnings.includes(warnings[2]));
});
test('IR02 C4 source carry-forward warning is visible as historical rather than reinstating old restraint decisions',()=>{
 const d=load();d.importWarnings.push('IR-PRIOR: unresolved historical source item');d.exchangeRestraintIssues=['IR-PRIOR: unresolved historical source item'];
 const e=buildIsoExchange(d),r=fromIsoUxmlXml(e.xml);
 assert.ok(r.importWarnings.some(w=>w.includes('IR-PRIOR')&&w.includes('Prior source')));
 assert.ok(!r.exchangeRestraintIssues?.some(w=>w.includes('IR-PRIOR')));
 const q=fromIsoUxmlXml(buildIsoExchange(r).xml);
 assert.equal(q.importWarnings.filter(w=>w.includes('IR-PRIOR')).length,1);
});
for(const sign of [1,-1])for(const [gapMm,frictionCoefficient,normalStiffnessNPerMm,tangentialStiffnessNPerMm] of [[2.5,.3,1200,2300],[0,0,1500,2400],[8,.55,1750,2900]])test('IR02 C5 signed contact '+sign+' gap '+gapMm+' preserves friction and both stiffnesses in native and exchange',()=>{
 const d=applyNodeSupport(route(),'N2',{preset:'FRICTION_SHOE',gapMm,frictionCoefficient,normalStiffnessNPerMm,tangentialStiffnessNPerMm}).doc;
 d.nodes.find(n=>n.id==='N2').meta.contacts[0].sign=sign;
 const expected={id:'N2:shoe',nodeId:'N2',axis:'z',sign,gapMm,frictionCoefficient,normalStiffnessNPerMm,tangentialStiffnessNPerMm};
 const e=buildIsoExchange(d);assert.equal(Boolean(e.project),sign===-1);
 if(sign===-1)assert.match(e.warning,/bearing direction/);
 for(const r of [native(d),fromIsoUxmlXml(e.xml)]) assert.deepEqual(r.nodes.find(n=>n.id==='N2').meta.contacts[0],expected);
});
test('IR02 G1 valid stated axes are not treated as assumed source basis',()=>{
 const g=source();g.header.axes={version:'uxml-axes/1',stored:{id:'PSI116_XYZ_MM',up:'+Z',unit:'mm'},source:{format:'explicit engineering source',up:'+Z',map:'X,Y,Z',plantNorth:null}};
 const d=fromIsoUxmlXml(serializeIsoUxmlGraph(g)),r=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(d));
 assert.ok(!r.importWarnings?.includes(warnings[0]));
});
test('IR02 G2 multiple source exchanges do not change identity or duplicate warning records',()=>{
 const d=load(),a=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(d)),b=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(a));
 assert.equal(new Set(b.importWarnings).size,3);
 assert.deepEqual(b.importWarnings,a.importWarnings);assert.deepEqual(b.nodes,a.nodes);assert.deepEqual(b.segments,a.segments);
});

test('IR01 C6 malformed native archive stays visible, and cannot downgrade a CII14 review into general custody',()=>{
 const d=load(),g=parseIsoUxmlGraph(toIsoUxmlXml(d)),a=g.adapter.isoDocState.sourceArchive;
 delete a.state.sourceMap.graph.supports;
 const r=fromIsoUxmlXml(serializeIsoUxmlGraph(g));
 assert.equal(r.sourceMap,undefined);assert.deepEqual(r.nodes,json(d.nodes));
 assert.match(r.importWarnings.join(' '),/source archive.*not applied/i);
 assert.deepEqual(r.unresolvedSourceArchive,a);
 const c=parseIsoUxmlGraph(toIsoUxmlXml(d));
 const original=c.adapter.isoDocState.sourceArchive.state.sourceMap.graph;
 original.adapter.name='cii-to-uxml';original.header.axes={source:{format:'CII 14'}};original.header.analysisRelease='BLOCKED';
 assert.throws(()=>fromIsoUxmlXml(serializeIsoUxmlGraph(c)),/CII14_REVIEW_ARCHIVE_CUSTODY/);
});

test('IR06 scale: connected source pipe identities, explicit physical fields and edited native roundtrip',()=>{
 const g=parseIsoUxmlGraph(raw);
 for(const key of ['sources','mappings','pipelines','components','anchors','ports','segments','supports','topologyHints','rayEvidence','lossContract','diagnostics'])g[key]=[];
 g.adapter={schema:'piping-adapter/v1',idNamespace:'IR06-scale'};
 g.header={source:'independent scale control'};
 g.units={coordinates:'MM',length:'MM',temperature:'C',pressure:'kPa',bore:'MM'};
 const n=1000;
 for(let i=0;i<n;i++){
  const id='P'+(i+1),a=id+':a1',b=id+':a2';
  g.components.push({id,type:'PIPE',normalizedType:'PIPE',diameter:114.3,thickness:6.02,bore:100,rawAttributes:{MATERIAL:'A106-B',SCHEDULE:'40','TEMPERATURE-1':80,'PRESSURE-1':1250,'IR-OPAQUE':id}});
  g.anchors.push({id:a,componentId:id,role:'EP1',point:{x:i*1000,y:0,z:500}},{id:b,componentId:id,role:'EP2',point:{x:(i+1)*1000,y:0,z:500}});
  g.segments.push({id:id+':SEG',componentId:id,type:'PIPE_AXIS',startAnchorId:a,endAnchorId:b,bore:100,length:1000,lengthUnit:'MM'});
 }
 const d=fromIsoUxmlXml(serializeIsoUxmlGraph(g));
 assert.equal(d.nodes.length,n+1);assert.equal(d.segments.length,n);
 for(let i=0;i<n;i++){
  assert.equal(d.nodes[i].x,i*1000);assert.equal(d.segments[i].startNodeId,d.nodes[i].id);assert.equal(d.segments[i].endNodeId,d.nodes[i+1].id);
  assert.equal(d.segments[i].diameter,114.3);assert.equal(d.segments[i].thickness,6.02);assert.equal(d.segments[i].material,'A106-B');assert.equal(d.segments[i].meta.sourceComponentId,'P'+(i+1));
 }
 d.nodes[0].x=-250;const r=native(d);
 assert.equal(r.nodes[0].x,-250);assert.equal(r.sourceMap.nodes[0].x,0);assert.equal(r.sourceMap.graph.components.length,n);
 assert.deepEqual(r.sourceMap.graph.components,g.components);assert.deepEqual(r.sourceMap.graph.anchors,g.anchors);
 // Negative controls after the last valid member: index must not accept missing or coincident endpoints.
 const last=g.segments.at(-1),end=last.endAnchorId;
 last.endAnchorId='MISSING';assert.throws(()=>fromIsoUxmlXml(serializeIsoUxmlGraph(g)),/missing endpoint or zero 3D length/);
 last.endAnchorId=last.startAnchorId;assert.throws(()=>fromIsoUxmlXml(serializeIsoUxmlGraph(g)),/missing endpoint or zero 3D length/);
 last.endAnchorId=end;
});
test('IR06 native repeated opens preserve separate current and archived source ownership',()=>{
 const d=load(),xml=toIsoUxmlXml(d),a=fromIsoUxmlXml(xml),b=fromIsoUxmlXml(xml);
 a.sourceMap.nodes[0].x=15;a.nodes[0].x=-25;
 assert.equal(b.sourceMap.nodes[0].x,0);assert.equal(b.nodes[0].x,0);
 assert.equal(a.sourceMap.nodes[0].x,15);assert.equal(a.nodes[0].x,-25);
});

test('IR06B large XML attributes retain exact escaping across chunk boundaries',()=>{
 const limit=256*1024, prefix=JSON.stringify({archive:''}).indexOf('""')+1;
 const values=[`&"'<>&amp;&quot;&apos;&lt;&gt;`, 'a'.repeat(limit-50)+'&"<😀>',
  'a'.repeat(limit)+'<&amp;😀>', 'a'.repeat(limit-prefix-1)+'😀&',
  ('a&"\u2019<😀>').repeat(limit), '</Adapter><Item data="&quot;" />', ''];
 const entities={'&':'&amp;','"':'&quot;',"'":'&apos;','<':'&lt;','>':'&gt;'};
 for(const archive of values){
  const graph=source();graph.adapter={archive};
  const expected=JSON.stringify(graph.adapter).replace(/[&"'<>]/g,char=>entities[char]);
  const xml=serializeIsoUxmlGraph(graph);
  assert.equal(xml.split('\n').find(line=>line.startsWith('  <Adapter data=')),`  <Adapter data="${expected}" />`);
  assert.equal(parseIsoUxmlGraph(xml).adapter.archive,archive);
 }
});

test('IR06B large opaque source field remains exact after a scoped native edit and reopen',()=>{
 const graph=source(),opaque=('A&"<😀>\u2019').repeat(50000);
 graph.components[0].rawAttributes['IR06B-OPAQUE']=opaque;
 const doc=fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
 const original=doc.nodes[0].x;doc.nodes[0].x=original-250;
 const reopened=native(doc);
 assert.equal(reopened.nodes[0].x,original-250);
 assert.equal(reopened.sourceMap.nodes[0].x,original);
 assert.equal(reopened.sourceMap.graph.components[0].rawAttributes['IR06B-OPAQUE'],opaque);
 for(const key of keys)assert.deepEqual(reopened.sourceMap.graph[key],graph[key]);
});
