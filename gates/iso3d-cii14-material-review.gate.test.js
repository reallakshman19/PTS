import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {ISO_MATERIAL_CODES} from '../src/iso3d/isoMaterialLibrary.js';
import {previewCii14MaterialReview,applyCii14MaterialReview,verifyCii14MaterialArchive} from '../src/iso3d/cii14/ciiMaterialReview.js';
import {fromIsoUxmlXml,toIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {undoIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {stableJson} from '../src/iso3d/cii14/ciiReviewCustody.js';
const load=async c=>JSON.parse(fs.readFileSync(new URL('../pipetools/data/iso-materials/v1/code-'+c+'.json',import.meta.url),'utf8'));
test('source material review is evidence-only, exact archive, Undo/stale/tampered receipts fail closed',async()=>{
 const doc=fromIsoUxmlXml(fs.readFileSync(new URL('../fixtures/cii14-wh-peer-control.uxml',import.meta.url),'utf8'));
 assert.equal((await previewCii14MaterialReview(doc,false,load)).ok,false);
 const p=await previewCii14MaterialReview(doc,true,load);assert.ok(p.ok,p.reason);assert.deepEqual(p.receipt.totals,{elements:1,proposed:0,preserved:3,tiny:0,unresolved:0,codeMismatch:0});
 const d=applyCii14MaterialReview(doc,p);assert.equal(d.nodes,doc.nodes);assert.equal(d.segments,doc.segments);assert.equal(applyCii14MaterialReview({...doc},p),null);assert.equal(undoIsoDoc(d).cii14SourceReview.materialReview,undefined);
 const reopened=fromIsoUxmlXml(toIsoUxmlXml(d));assert.equal(stableJson(reopened.cii14SourceReview.materialReview),stableJson(p.receipt));assert.equal(await verifyCii14MaterialArchive(reopened,load),true);
 reopened.cii14SourceReview.materialReview.rows[0].properties.poisson.value=.49;await assert.rejects(verifyCii14MaterialArchive(reopened,load),/receipt differs/);
 const manifest=JSON.parse(fs.readFileSync(new URL('../pipetools/data/iso-materials/v1/source-sha256.json',import.meta.url)));assert.equal(Object.keys(manifest.files).filter(x=>x.startsWith('code-')).length,ISO_MATERIAL_CODES.length);
});
