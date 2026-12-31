import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows,searchHandoffIssue} from '../pipetools/js/search/search.js';
import {mergeSearchQuery,removeFacetFromQuery} from '../pipetools/js/search/searchController.js';
import {queryTokenForFacet} from '../pipetools/js/search/searchFacets.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
import {selectedDrawingIdentity} from '../pipetools/js/svg/selectedDrawingIdentity.js';
import {teeSizeRoles} from '../pipetools/js/search/teeQuery.js';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const index=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
const catalogue=canonicalCatalogRows(json('pipetools/data/db-index.json').families.flatMap(f=>f.repositoryPaths.flatMap(p=>json(p).rows))).map(normalizePipeSpecRow);
const sorted=r=>r.rows.map(x=>x.id).sort();
const red=(run,branch,s='40')=>'FITTING|TEE_REDUCING|NPS'+run+'x'+branch+'|SCH'+s+'|METRIC';
const equal=(run,s='40')=>'FITTING|TEE_STRAIGHT|NPS'+run+'|SCH'+s+'|METRIC';
const expect=(q,id)=>{
 for(const rows of [index,catalogue]){const out=applySearchToRows(q,rows);assert.deepEqual(sorted(out),[id],q);assert.equal(out.results[0].matchType,'structured');assert.equal(out.parsed.selectionRequired,undefined);assert.deepEqual(out.parsed.warnings,[]);}
};
for(const [q,id] of [
 ['TEE 4" 2" SCH40',red('4','2')],['TEE 4x2 SCH40',red('4','2')],
 ['REDUCING TEE 4" 2" SCH40',red('4','2')],['TEE NPS4 NPS2 SCH40',red('4','2')],
 ['TEE RUN 4" BRANCH 2" SCH40',red('4','2')],['TEE BRANCH 2" RUN 4" SCH40',red('4','2')],
 ['TEE RUN NPS4 BRANCH NPS2 SCH40',red('4','2')],['TEE RUN 4 BRANCH 2 SCH40',red('4','2')],
 ['TEE 4x4 SCH40',equal('4')],['EQUAL TEE 4" SCH40',equal('4')],['EQUAL TEE 4" 4" SCH40',equal('4')],
 ['TEE RUN 4" BRANCH 4" SCH40',equal('4')],['TEE 4" 1 1/2" SCH40',red('4','1+1/2')],
 ['TEE 4x2 1/2 SCH40',red('4','2+1/2')],['TEE 6x4 SCH40',red('6','4')],
 ['TEE DN100 4x2 SCH40',red('4','2')],['TEE DN100 4x4 SCH40',equal('4')],
 ['PIPE DN150 6" SCH40','PIPE|NPS6|SCH40'],
 ['PIPE DN15 1/2" SCH40','PIPE|NPS0+1/2|SCH40'],
 ['PIPE DN 15 1/2" SCH40','PIPE|NPS0+1/2|SCH40'],
 ['PIPE NPS1 1/2" SCH40','PIPE|NPS1+1/2|SCH40'],
 ['PIPE SCH40 1/2"','PIPE|NPS0+1/2|SCH40'],
 ['FLANGE CL150 1/2" RF WN','FLANGE|WN|NPS0+1/2|CL150|METRIC'],
 ['FLANGE DN50 2" CL150 RF SO','FLANGE|SO|NPS2|CL150|METRIC'],
])test('Exact size roles '+q,()=>expect(q,id));
for(const q of ['TEE 2x4 SCH40','REDUCING TEE 4x4 SCH40','EQUAL TEE 4x2 SCH40','TEE 4x2x1 SCH40','TEE BRANCH 2" SCH40','TEE RUN 4" RUN 6" BRANCH 2" SCH40','TEE RUN 4" BRANCH 2" BRANCH 3" SCH40','TEE 4" 2" 3" SCH40','PIPE 4" 2" SCH40'])test('No implicit reversal or substitution '+q,()=>{
 for(const rows of [index,catalogue]){const r=applySearchToRows(q,rows);assert.equal(r.rows.length,0,q);assert.ok(r.parsed.conflicting);assert.ok(r.parsed.warnings.length);}
});
for(const [q,msg] of [['PIPE DN150 8" SCH40','DN 200'],['PIPE DN100 2" SCH40','DN 50'],['TEE DN50 4x2 SCH40','DN 100'],['EQUAL TEE DN150 4" SCH40','DN 100'],['FLANGE DN150 8" CL150 RF WN','DN 200'],['PIPE DN25 1/2" SCH40','DN 15']])test('Source-based DN conflict '+q,()=>{
 for(const rows of [index,catalogue]){const r=applySearchToRows(q,rows);assert.equal(r.rows.length,0);assert.equal(r.parsed.reviewConflict,false);assert.ok(r.parsed.warnings.some(w=>w.includes('Conflicting nominal sizes')&&w.includes(msg)),r.parsed.warnings.join(' '));}
});
test('Generic run choice offers type and explicit equal and reducing sizes, with no confirmed selection',()=>{
 for(const rows of [index,catalogue]){
  const r=applySearchToRows('TEE 4" SCH40',rows);assert.equal(r.rows.length,6);assert.equal(r.parsed.selectionRequired,true);assert.ok(r.results.every(x=>x.matchType==='selection-required'&&searchHandoffIssue(x)));
  assert.deepEqual(r.facets.groups.find(x=>x.key==='subtype').items.map(x=>x.value).sort(),['TEE_REDUCING','TEE_STRAIGHT']);
  const sizes=r.facets.groups.find(x=>x.key==='nps');assert.equal(sizes.label,'Run × branch');assert.ok(sizes.items.some(x=>x.value==='4x4'));assert.ok(sizes.items.some(x=>x.value==='4x2'));
  for(const [size,id] of [['4x4',equal('4')],['4x2',red('4','2')],['4x1+1/2',red('4','1+1/2')]]){const q=mergeSearchQuery('TEE 4" SCH40','nps',queryTokenForFacet('nps',size));assert.deepEqual(sorted(applySearchToRows(q,rows)),[id],q);}
  const q=mergeSearchQuery('TEE 4" SCH40','subtype','TEE STRAIGHT');assert.deepEqual(sorted(applySearchToRows(q,rows)),[equal('4')]);
 }
});
test('Reducing tee run without branch is an explicit browse operation',()=>{const r=applySearchToRows('REDUCING TEE 4" SCH40',index);assert.equal(r.rows.length,5);assert.equal(r.parsed.selectionRequired,true);assert.ok(r.facets.groups.find(x=>x.key==='nps').items.every(x=>x.value!=='4x4'));});
test('Unrelated facet edit preserves source size conflict until user corrects it',()=>{
 const q=mergeSearchQuery('PIPE DN150 8" SCH40','schedule','SCH80');assert.equal(applySearchToRows(q,index).rows.length,0);assert.match(applySearchToRows(q,index).parsed.warnings.join(' '),/Conflicting nominal sizes/);
 assert.equal(applySearchToRows(removeFacetFromQuery('PIPE DN150 8" SCH40','dn'),index).parsed.conflicting,undefined);
});
test('Run branch identities match original matrix rows and headers, not inferred dimensions',()=>{
 for(const id of [red('4','2'),red('4','1+1/2'),red('6','4'),red('8','6'),equal('4'),equal('6')]){
  const r=catalogue.find(r=>r.id===id);assert.ok(r);const lines=fs.readFileSync(r.source,'utf8').split(/\r?\n/).map(l=>l.split(',')),parts=r.nps.split('x'),source=lines[r.sourceRowNumber-1];
  assert.equal(source[0],parts[0]);assert.equal(Number(source[1]),r.dn);if(parts.length===2){const col=lines[1].indexOf(parts[1]);assert.ok(col>=4);assert.equal(Number(source[col]),r.dimensions.branchCenterToEndMm.value);}
  const roles=teeSizeRoles(r);assert.equal(roles.run,parts[0].replaceAll('+',' '));assert.equal(roles.branch,(parts[1]??parts[0]).replaceAll('+',' '));
  assert.match(renderPipeSpecInspector(r),/Run NPS .* × Branch NPS /);assert.ok(selectedDrawingIdentity(r).size.some(x=>x.startsWith('Branch NPS')));
 }
});

test('Explicit nominal conflict resolution retains chosen designation and schedule',()=>{
 const q='PIPE DN150 8" SCH40';
 for(const [remove,id] of [['dn','PIPE|NPS8|SCH40'],['nps','PIPE|NPS6|SCH40']]){
  const revised=removeFacetFromQuery(q,remove,{preserveOtherSize:true});expect(revised,id);
 }
});
