import test from 'node:test';
import assert from 'node:assert/strict';
import { planIsoExplicitTie,previewIsoExplicitTie } from '../pipetools/js/iso3d/isoExplicitTie.js';
import { extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
const n=(id,x,y,z,meta={})=>({id,x,y,z,meta});
const base=()=>({nodes:[n('N1',0,0,0),n('N2',1000,0,0,{sourceRestraints:[{direction:'-Z',gap:0}]}),n('N3',1000,1,0),n('N4',0,0,0)],segments:[],activeDefaults:{},nextNodeSeq:5,nextSegSeq:1,activeNodeId:'N1',history:{past:[],future:[]}});
test('exact target ID and coordinates remain unchanged; no new node and no restraint rewriting',()=>{
 const d=base(),raw=JSON.stringify(d),p=planIsoExplicitTie(d,'N1','N2','+X');assert.equal(p.ok,true);assert.equal(p.lengthMm,1000);
 const a=extricateRouteFromNode(d,{...p,type:'PIPE'});assert.deepEqual(a.nodes,d.nodes);assert.equal(a.nextNodeSeq,5);assert.equal(a.segments[0].endNodeId,'N2');assert.equal(JSON.stringify(d),raw);
});
test('reject self, unknown, coincident, off-axis, wrong locked axis, duplicate in either direction',()=>{
 const d=base();for(const [f,t,k] of [['N1','N1','AUTO'],['N1','bad','AUTO'],['N1','N4','AUTO'],['N1','N3','AUTO'],['N1','N2','-X']])assert.equal(planIsoExplicitTie(d,f,t,k).ok,false);
 for(const [startNodeId,endNodeId] of [['N1','N2'],['N2','N1']])assert.equal(planIsoExplicitTie({...d,segments:[{startNodeId,endNodeId}]},'N1','N2').ok,false);
});
test('ambiguous projected candidates fail closed; explicit isolated onscreen target wins; no hit stays blocked',()=>{
 const d=base(),proj={nodeProj:new Map([['N1',{x:0,y:0}],['N2',{x:100,y:50}],['N3',{x:103,y:51}],['N4',{x:200,y:200}]])};
 assert.match(previewIsoExplicitTie(d,proj,d.nodes[0],{x:100,y:50,viewScale:1},'AUTO').error,/Ambiguous/);
 const clean={...proj,nodeProj:new Map([...proj.nodeProj].filter(([k])=>k!=='N3'))};
 assert.equal(previewIsoExplicitTie(d,clean,d.nodes[0],{x:100,y:50,viewScale:1},'AUTO').connectToNodeId,'N2');
 assert.equal(previewIsoExplicitTie(d,clean,d.nodes[0],{x:70,y:100,viewScale:1},'AUTO').ok,false);
});
test('active working plane rejects offset and normal-axis targets without changing coordinates',()=>{
 const d=base();
 assert.equal(planIsoExplicitTie(d,'N1','N2','+X','XY',0).ok,true);
 assert.match(planIsoExplicitTie(d,'N1','N2','+X','XY',10).error,/working plane/);
 assert.equal(planIsoExplicitTie(d,'N1','N2','+X','YZ',0).ok,false);
});
