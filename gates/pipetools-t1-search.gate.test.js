import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows,searchHandoffIssue,parseEngineeringSearch} from '../pipetools/js/search/search.js';
import {removeFacetFromQuery} from '../pipetools/js/search/searchController.js';
import {toDashboardFilterPatch,filterPipeSpecRows} from '../pipetools/js/pipespecFilters.js';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const index=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
const catalogue=canonicalCatalogRows(json('pipetools/data/db-index.json').families.filter(f=>['PIPE','REDUCER','FLANGE','VALVE','FITTING'].includes(f.family)).flatMap(f=>f.repositoryPaths.flatMap(p=>json(p).rows))).map(normalizePipeSpecRow);
const sorted=rows=>rows.map(x=>x.id).sort();
const query=(q)=>applySearchToRows(q,index);
const exact=(q,ids)=>{
 const a=query(q),b=applySearchToRows(q,catalogue);
 assert.deepEqual(sorted(a.rows),[...ids].sort(),q);
 assert.deepEqual(sorted(b.rows),[...ids].sort(),q+' full catalogue');
 assert.ok(a.results.every(x=>x.matchType==='structured'&&!searchHandoffIssue(x)),q);
 assert.deepEqual(a.parsed.warnings,[],q);
 assert.deepEqual(sorted(filterPipeSpecRows(b.rows,toDashboardFilterPatch(b.parsed.filters))),sorted(b.rows),q+' dashboard filter');
};
const pipe=(n,s,m)=>'PIPE|NPS'+n+'|SCH'+s+(m?'|MAT'+m:'');
const family=(n,s,grades)=>grades.map(g=>pipe(n,s,g));
const ss=['A312TP304','A312TP304L','A312TP316','A312TP316L'];
const ds=['A790S31803','A790S32205'];
const sd=['A790S32750','A790S32760'];
const materials=[
 ['PIPE DN150 SCH40 CS',[pipe('6','40')]],
 ['PIPE NPS 4 SCH40 CARBON STEEL',[pipe('4','40')]],
 ['PIPE 6" SCH40S SS',family('6','40S',ss)],
 ['PIPE DN150 SS',['10S','40S','5S','80S'].flatMap(s=>family('6',s,ss))],
 ['PIPE DN150 ASTM A312 TP304 SCH40S',[pipe('6','40S','A312TP304')]],
 ['PIPE 6" SCH40S TP304L',[pipe('6','40S','A312TP304L')]],
 ['PIPE DN150 A312 TP316 SCH40S',[pipe('6','40S','A312TP316')]],
 ['PIPE 6" SCH40S TP316L',[pipe('6','40S','A312TP316L')]],
 ['PIPE 6" SCH40S DUPLEX STAINLESS STEEL',family('6','40S',ds)],
 ['PIPE DN150 SCH40S SDSS',family('6','40S',sd)],
 ['PIPE 6" SCH40S ASTM A790 UNS S31803',[pipe('6','40S','A790S31803')]],
 ['PIPE 6" SCH40S S32760',[pipe('6','40S','A790S32760')]],
 ['PIPE DN150 SCH40S SUPER DUPLEX',family('6','40S',sd)],
 ['PIPE DN150 SCH40S STAINLESS STEEL',family('6','40S',ss)],
];
for(const [q,ids] of materials)test('T1-01 exact source identity '+q,()=>exact(q,ids));
const negativeMaterials=[
 'PIPE 6" SCH40S CS SS','PIPE DN150 CS A312 TP304',
 'PIPE 6" SCH40S DSS A790 S32750','PIPE 6" SCH40S A312 TP304 TP316',
 'PIPE DN150 ASTM A106','PIPE 6" SCH40S ASTM A312 TP999',
 'PIPE DN150 SS ASTM A106','PIPE 6" SCH40S A790 S99999',
 'PIPE 6" SCH40S SDSS TP304','PIPE 6" SCH40S CS DSS',
];
for(const q of negativeMaterials)test('T1-01 no false exact '+q,()=>{
 for(const pool of [index,catalogue]){
  const a=applySearchToRows(q,pool);
  assert.ok(a.results.every(x=>x.matchType!=='structured'&&searchHandoffIssue(x)),q);
 }
});
const reducer=(kind,l,s,sch='40')=>'REDUCER|'+kind+'|NPS'+l+'|NPS'+s+'|SCH'+sch;
const p20=[
 ['CONCENTRIC REDUCER 6" 4" SCH40','CONCENTRIC','6','4'],
 ['ECCENTRIC REDUCER 6" 4" SCH40','ECCENTRIC','6','4'],
 ['CONCENTRIC REDUCER 6X4 SCH40','CONCENTRIC','6','4'],
 ['ECCENTRIC REDUCER 6 x 4 SCH40','ECCENTRIC','6','4'],
 ['CONCENTRIC REDUCER 6×4 SCH40','CONCENTRIC','6','4'],
 ['ECCENTRIC REDUCER 6" TO 4" SCH40','ECCENTRIC','6','4'],
 ['CONCENTRIC REDUCER NPS6 NPS4 SCH40','CONCENTRIC','6','4'],
 ['ECCENTRIC REDUCER NPS 6 TO NPS 4 SCH40','ECCENTRIC','6','4'],
 ['CONCENTRIC REDUCER 8" 6" SCH40','CONCENTRIC','8','6'],
 ['ECCENTRIC REDUCER 8" 6" SCH40','ECCENTRIC','8','6'],
 ['CONCENTRIC REDUCER 4" 2" SCH40','CONCENTRIC','4','2'],
 ['ECCENTRIC REDUCER 4" TO 2" SCH40','ECCENTRIC','4','2'],
 ['CONCENTRIC REDUCER 1-1/2" 3/4" SCH40','CONCENTRIC','1+1/2','0+3/4'],
 ['ECCENTRIC REDUCER 1 1/2" TO 3/4" SCH40','ECCENTRIC','1+1/2','0+3/4'],
 ['CONCENTRIC REDUCER 6 INCH 4 INCH SCH40','CONCENTRIC','6','4'],
 ['ECCENTRIC REDUCER NPS 6 4" SCH40','ECCENTRIC','6','4'],
 ['CONCENTRIC REDUCER 10" 8" SCH40','CONCENTRIC','10','8'],
 ['ECCENTRIC REDUCER 10" TO 8" SCH40','ECCENTRIC','10','8'],
 ['CONCENTRIC REDUCER 6" 4" SCH80','CONCENTRIC','6','4','80'],
 ['ECCENTRIC REDUCER 8" 6" SCH80','ECCENTRIC','8','6','80'],
];
for(const [q,k,l,s,sch] of p20)test('T1-02 exact ordered size '+q,()=>exact(q,[reducer(k,l,s,sch)]));
const n20=[
 'REDUCER 4x6 SCH40','REDUCER 4" 6" SCH40','REDUCER 6x6 SCH40','REDUCER 6" 6" SCH40',
 'REDUCER 6" 4" 2" SCH40','REDUCER 6x4 8" SCH40','REDUCER 6x4 8x6 SCH40','REDUCER 6x4 SCH40 SCH80',
 'REDUCER 6x4 SCH9999','REDUCER 999x4 SCH40','REDUCER 6x0 SCH40','REDUCER NPS4 TO NPS6 SCH40',
 'REDUCER 3/4" 1-1/2" SCH40','REDUCER 6x4 CONCENTRIC ECCENTRIC SCH40','PIPE 6" 4" SCH40',
 'VALVE GATE 6" 4" CL150 RF','FLANGE 6" 4" RF CL150','REDUCER 6x4 DN999 SCH40','REDUCER 6x4 SCH40 ASTM A106','REDUCER 6x4 SCH40 CS SS',
];
for(const q of n20)test('T1-02 reject ambiguous/impossible '+q,()=>{
 for(const pool of [index,catalogue]){
  const a=applySearchToRows(q,pool);
  assert.ok(a.results.every(x=>x.matchType!=='structured'&&searchHandoffIssue(x)),q);
 }
});
test('material and ordered size are preserved when editing unrelated facets',()=>{
 const m=removeFacetFromQuery('PIPE DN150 ASTM A312 TP304 SCH40S','schedule');assert.equal(parseEngineeringSearch(m).filters.materialGrade,'A312 TP304');
 const f=removeFacetFromQuery('PIPE DN150 SS SCH40S','schedule');assert.equal(parseEngineeringSearch(f).filters.materialFamily,'SS');
 const r=removeFacetFromQuery('CONCENTRIC REDUCER 6" 4" SCH40','schedule');assert.equal(parseEngineeringSearch(r).filters.nps,'6x4');
 const x=query('PIPE DN150 SS');assert.ok(x.facets.groups.some(x=>x.key==='materialGrade'));
 assert.ok(x.chips.some(x=>x.label==='Material family'&&x.value==='SS'));
});

test('unrelated facet changes cannot silently resolve a material or reducer conflict',()=>{
 for(const q of ['PIPE DN150 CS SS SCH40','PIPE DN150 ASTM A106 SCH40','REDUCER 6" 4" 2" SCH40']){
  const edited=removeFacetFromQuery(q,'schedule'),a=query(edited);
  assert.ok(a.results.every(x=>x.matchType!=='structured'&&searchHandoffIssue(x)),edited);
  assert.ok(a.parsed.warnings.length>0,edited);
 }
});
