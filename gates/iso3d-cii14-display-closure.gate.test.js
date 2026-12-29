import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {previewCii14DisplayClosure,applyCii14DisplayClosure,verifyCii14DisplayClosureArchive} from '../src/iso3d/cii14/ciiDisplayClosureReview.js';
import {fromIsoUxmlXml,toIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {undoIsoDoc} from '../src/iso3d/isoRouteModel.js';
test('native display closure source receipt reopens unchanged, undo and tampered receipt refusal',async()=>{
 const d=fromIsoUxmlXml(fs.readFileSync(new URL('../fixtures/cii14-wh-peer-control.uxml',import.meta.url),'utf8'));const p=await previewCii14DisplayClosure(d,true);assert.ok(p.ok,p.reason);assert.equal(p.receipt.rows.length,1);
 const next=applyCii14DisplayClosure(d,p);assert.equal(next.nodes,d.nodes);assert.equal(next.segments,d.segments);assert.equal(undoIsoDoc(next).cii14SourceReview.displayClosureReview,undefined);
 const reopen=fromIsoUxmlXml(toIsoUxmlXml(next));assert.equal(await verifyCii14DisplayClosureArchive(reopen),true);reopen.cii14SourceReview.displayClosureReview.rows[0].correctionMm[0]=123;await assert.rejects(verifyCii14DisplayClosureArchive(reopen),/differs/);
 assert.equal((await previewCii14DisplayClosure({...d,nodes:d.nodes.map((n,i)=>i?n:{...n,x:n.x+1})},true)).ok,false);
});
test('native rigid correction transfers only the exact span onto a continuing straight pipe; protected and excessive alternatives refused',async()=>{
 const {rigidSpanAlternative}=await import('../src/iso3d/cii14/ciiRigidSpanRepair.js');
 const row={element:54,sourceLine:10,from:1,to:2,lengthMm:146.05},native={status:'VERIFIED_ORIGINAL_BYTES',rows:[],geometry:{anchors:[]},rigids:{rows:[row]},bends:{rows:[]}},stations=[{id:'a',station:1,point:[0,0,0]},{id:'b',station:2,point:[148.4,0,0]},{id:'c',station:3,point:[948.4,0,0]}],members=[{id:'r',element:54,a:'a',b:'b',type:'FLANGE'},{id:'p',element:55,a:'b',b:'c',type:'PIPE'}],args={native,row,stations,members,station:2,toleranceMm:2.36};
 const p=rigidSpanAlternative(args);assert.ok(p.ok,p.reason);assert.ok(Math.abs(p.newPoint[0]-146.05)<1e-10);assert.ok(Math.abs(p.newPipeLengthMm-802.35)<1e-10);assert.equal(rigidSpanAlternative({...args,toleranceMm:2}).ok,false);assert.equal(rigidSpanAlternative({...args,native:{...native,rows:[{node:2}]}}).ok,false);assert.equal(rigidSpanAlternative({...args,members:[...members,{id:'branch',a:'b',b:'c',type:'PIPE'}]}).ok,false);
});
