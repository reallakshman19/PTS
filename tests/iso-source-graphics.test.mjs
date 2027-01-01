import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlParser.js';import {isoSourceGraphic} from '../pipetools/js/iso3d/isoSourceGraphic.js';import {isoInlineMarkSvg} from '../pipetools/js/iso3d/isoInlineMarks.js';import {junctionSymbolSvg} from '../pipetools/js/iso3d/isoSymbols.js';import {isoExplorerRecords} from '../pipetools/js/iso3d/isoLeftExplorer.js';
const p={x:0,y:0},q={x:80,y:0};const mark=(s,source)=>isoInlineMarkSvg(s,p,q,18,'#14b8a6',undefined,undefined,source);
const doc=()=>fromIsoUxmlXml(readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
test('WT01 source identifies two single WN flanges and opposite actual mating faces, flanged gate valve; no model mutation',()=>{
 const d=doc(),raw=JSON.stringify(d),flanges=d.segments.filter(s=>s.type==='FLANGE');assert.equal(flanges.length,2);
 for(const [s,face,role] of [[flanges[0],'end','EP2'],[flanges[1],'start','EP1']]){
  const e=isoSourceGraphic(d,s);assert.equal(e.flangeFace,face);assert.equal(e.faceRole,role);assert.match(mark(s,e),/data-iso-flange-symbol="single-wn"/);assert.match(mark(s,e),new RegExp('data-iso-flange-face="'+face+'"'));
 }
 const valve=d.segments.find(s=>s.type==='VALVE'),e=isoSourceGraphic(d,valve);assert.equal(e.endType,'FLANGED');assert.match(mark(valve,e),/data-iso-valve-end-source="flanged"/);assert.match(mark(valve,e),/data-iso-valve-symbol="gate"/);
 assert.equal(JSON.stringify(d),raw);const r=isoExplorerRecords(d);assert.ok(r.fittings.some(x=>x.title.includes('WN')&&x.detail.includes('Face end')));assert.ok(r.spans.some(x=>x.detail.includes('Sch 40')));
});
test('changed catalog/endpoint prevents stale source orientation; reversed same physical IDs flips face',()=>{
 const d=doc(),s=d.segments.find(s=>s.type==='FLANGE'),e=isoSourceGraphic(d,s);
 assert.equal(isoSourceGraphic(d,{...s,meta:{...s.meta,catalogRowId:'DIFFERENT'}}),null);
 assert.equal(isoSourceGraphic(d,{...s,endNodeId:'NEW'}),null);
 assert.equal(isoSourceGraphic(d,{...s,startNodeId:s.endNodeId,endNodeId:s.startNodeId}).flangeFace,e.flangeFace==='end'?'start':'end');
});
test('unresolved subtype or reducer orientation remains visible without inferred gate, pair or taper direction',()=>{
 assert.match(mark({type:'VALVE',meta:{}}),/data-iso-valve-symbol="generic"/);
 assert.match(mark({type:'VALVE',meta:{subtype:'PLUG'}}),/data-iso-valve-symbol="plug"/);
 assert.match(mark({type:'VALVE',meta:{subtype:'PSV'}}),/data-iso-valve-symbol="relief"/);
 assert.match(mark({type:'FLANGE',meta:{subtype:'WN'}}),/data-iso-flange-face="unset"/);
 assert.match(mark({type:'FLANGE',meta:{subtype:'PAIR'}}),/data-iso-flange-symbol="paired"/);
 assert.match(mark({type:'REDUCER',diameter:114.3,meta:{subtype:'ECCENTRIC'}}),/data-iso-flat-side="unset" data-iso-reducer-basis="unset"/);
 assert.match(mark({type:'REDUCER',diameter:60,meta:{subtype:'CONCENTRIC',outletOdMm:120}}),/data-iso-reducer-basis="declared"/);
 assert.match(junctionSymbolSvg({id:'N1',meta:{}},p,[1,2,3],new Map(),true),/junction-unclassified/);
});
import {isoCompactImportedPort} from '../pipetools/js/iso3d/isoSourceGraphic.js';
test('compact short imported port is conditional on projected span and explicit source hardware',()=>{
 const n={id:'A'},m=new Map([['A',{x:0,y:0}],['B',{x:10,y:0}]]),s={type:'FLANGE',startNodeId:'A',endNodeId:'B',meta:{sourceComponentId:'F1'}};
 assert.equal(isoCompactImportedPort(n,[s],m),true);assert.equal(isoCompactImportedPort(n,[{...s,meta:{}}],m),false);assert.equal(isoCompactImportedPort(n,[{...s,type:'PIPE'}],m),false);
 m.set('B',{x:50,y:0});assert.equal(isoCompactImportedPort(n,[s],m),false);
});

import {toIsoUxmlXml,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
test('IR01 native project reopen maintains both actual WT01 WN mating faces and rejects stale rebinding',()=>{
 const original=doc(), expected=[['S17','end','EP2'],['S21','start','EP1']];
 for(const restored of [fromIsoUxmlXml(toIsoUxmlXml(original)),fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(original))]){
  for(const [id,face,role] of expected){
   const s=restored.segments.find(s=>s.id===id),e=isoSourceGraphic(restored,s);
   assert.equal(e.flangeFace,face);assert.equal(e.faceRole,role);
   assert.match(mark(s,e),new RegExp('data-iso-flange-face="'+face+'"'));
   assert.equal(isoSourceGraphic(restored,{...s,endNodeId:'NEW'}),null);
   assert.equal(isoSourceGraphic(restored,{...s,startNodeId:s.endNodeId,endNodeId:s.startNodeId}).flangeFace,face==='end'?'start':'end');
  }
 }
});
