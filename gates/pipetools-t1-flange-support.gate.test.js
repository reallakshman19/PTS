import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {buildSlipOnFlanges} from '../src/db/sourceExpansionSlipOnFlanges.js';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
const pack=json('data/normalized/flanges-so-expanded.json'),index=json('pipetools/data/db-index.json'),manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const oldRows=index.families.flatMap(f=>f.repositoryPaths.filter(p=>!p.endsWith('flanges-so-expanded.json')).flatMap(p=>json(p).rows));
const ids=new Set(oldRows.map(r=>r.id));
const rows=canonicalCatalogRows([...oldRows,...pack.rows]).map(normalizePipeSpecRow);
const search=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
test('Generated 101 additional RF SO only, no collision, preserve old identities',()=>{
 assert.deepEqual(pack,buildSlipOnFlanges(read,ids));assert.equal(pack.rows.length,101);assert.equal(new Set(pack.rows.map(r=>r.id)).size,101);
 assert.ok(pack.rows.every(r=>!ids.has(r.id)&&r.facing==='RF'));assert.equal(rows.length,15068);assert.equal(search.length,rows.length);
 assert.deepEqual(pack.coverage.map(r=>[r.classRating,r.qualifiedRf,r.promoted,r.held]),[[150,20,20,3],[300,20,20,3],[400,20,20,3],[600,20,15,3],[900,19,19,4],[1500,7,7,16],[2500,0,0,23]]);
});
const fieldCols={dn:1,flangeOdMm:2,flangeThicknessMm:3,hubXMm:4,weldDiaMm:5,soBoreMm:9,rfDiaMm:10,rfHeightMm:11,pcdMm:18,boltCount:19,isoBoltSizeMm:25,weightKg:27};
for(const r of pack.rows)test('Raw metric source cells and exact SO SVG '+r.id,()=>{
 const lines=read(r.source).split(/\r?\n/),header=lines[1].split(','),cells=lines[r.sourceRow-1].split(',');
 assert.equal(header[9],'SO Bore');assert.equal(header[27],'so kg');assert.equal(r.nps,cells[0]);assert.equal(r.boltSizeUnc,cells[20]);
 for(const [field,col] of Object.entries(fieldCols)){assert.equal(r[field],Number(cells[col]),field);assert.equal(r.valueBasis[field],'SOURCE_VALUE',field);}
 assert.equal(selectDxfSymbol(manifest,r)?.sourceCode,'Flan2');assert.equal(r.wnLengthMm,undefined);
 const query='FLANGE NPS '+r.nps+' CL'+r.classRating+' RF SO';
 for(const pool of [search,rows]){const result=applySearchToRows(query,pool);assert.deepEqual(result.rows.map(x=>x.id),[r.id]);assert.equal(result.results[0].matchType,'structured');}
});
for(const q of ['FLANGE 2" CL2500 RF SO','FLANGE 24" CL1500 RF SO','FLANGE 2" CL150 RTJ SO','FLANGE 3/8" CL150 RF SO'])test('Source gap not fabricated: '+q,()=>{for(const pool of [search,rows])assert.equal(applySearchToRows(q,pool).rows.length,0);});
for(const q of ['BOLTSET','BOLT SET DN50 CL150','FLANGE BOLTSETS CL300','STUD BOLT 2" CL150','BOLTING'])test('Unsupported boltsets do not fall through: '+q,()=>{for(const pool of [search,rows]){const r=applySearchToRows(q,pool,{allowFuzzy:true});assert.equal(r.rows.length,0);assert.equal(r.parsed.unsupportedFamily,'BOLTSET');assert.match(r.parsed.warnings.join(' '),/Standalone boltset catalogue unavailable/);}});
test('Support defaults only, exact identity without invented manufacturer drawing or handoff',()=>{
 for(const [q,expected] of [['SUPPORT',['SUPPORT|GUIDE','SUPPORT|SHOE']],['PIPE SHOE',['SUPPORT|SHOE']],['GUIDE',['SUPPORT|GUIDE']],['SUPPORT DN50',[]]]){
  for(const pool of [search,rows])assert.deepEqual(applySearchToRows(q,pool).rows.map(r=>r.id).sort(),expected);
 }
 for(const r of rows.filter(r=>r.componentType==='SUPPORT')){assert.equal(r.dataStatus,'PROJECT_OVERRIDE');assert.equal(selectDxfSymbol(manifest,r),null);const html=renderPipeSpecInspector(r);assert.match(html,/PROJECT_DEFAULT only/);assert.doesNotMatch(html,/data-handoff-target/);}
});
