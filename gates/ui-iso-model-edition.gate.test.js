import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInitialIso3dState,restoreIso3dSession,serializeIso3dSession} from '../pipetools/js/iso3d/state.js';
import {renderIsoInspectorTabs} from '../pipetools/js/iso3d/isoInspectorLayout.js';
import {renderIso3dStripHtml} from '../pipetools/js/iso3d/isoCommandBar.js';
import {normalizeIsoModelColor} from '../pipetools/js/iso3d/isoModelDisplay.js';
import {assertIsoModelEdition} from '../scripts/iso-model-only-pages.mjs';
test('model edition preserves editing and exports, but never has a solver route',()=>{
 const iso=createInitialIso3dState(),tabs=renderIsoInspectorTabs('spec',null,0),strip=renderIso3dStripHtml(iso);
 assert.match(tabs,/data-iso-open="review"/);assert.doesNotMatch(tabs,/data-iso-open="(?:results|solver)"|data-iso-fitting-report/);
 for(const key of ['save-project','export-uxml','export-project-uxml','export-svg','export-pdf','import-uxml'])assert.match(strip,new RegExp('data-iso-action="'+key+'"'));
 assert.equal(iso.overlay.colorMode,'geometry');assert.equal(iso.overlay.displaced,false);assert.equal(iso.overlay.reactions,false);
});
test('legacy result mode and job cannot activate model-only results; solver configuration remains portable',()=>{
 const iso=createInitialIso3dState(),saved=serializeIso3dSession(iso),solverConfig={...saved.solverConfig,customMarker:'KEEP',spatialPath:'CYCLE'};
 const recovered=restoreIso3dSession({...saved,solverConfig,solverMode:'spatial-frame-3d',colorMode:'stress',showReactionVectors:true,job:{status:'DONE',result:{ok:true}}});
 assert.equal(recovered.job.status,'IDLE');assert.equal(recovered.overlay.colorMode,'geometry');assert.equal(recovered.overlay.reactions,false);
 assert.equal(recovered.solverMode,'spatial-frame-3d');assert.deepEqual(recovered.solverConfig,solverConfig);
 for(const old of ['stress','disp','wall','unknown'])assert.equal(normalizeIsoModelColor(old),'geometry');
});
test('negative package gate rejects reintroduced Iso analysis dispatcher and WASM runtime',()=>{
 const root=mkdtempSync(join(tmpdir(),'model-edition-'));
 try{
  mkdirSync(join(root,'pipetools/js/iso3d'),{recursive:true});
  assert.doesNotThrow(()=>assertIsoModelEdition(root));
  writeFileSync(join(root,'pipetools/js/iso3d/isoSolveWorker.js'),'');
  assert.throws(()=>assertIsoModelEdition(root),/Forbidden Iso analysis dispatch/);
  rmSync(join(root,'pipetools/js/iso3d/isoSolveWorker.js'));
  writeFileSync(join(root,'pipetools/js/iso3d/renamed.js'),'engine.runSolver("spatial-frame-3d",input)');
  assert.throws(()=>assertIsoModelEdition(root),/Forbidden Iso analysis call/);
  rmSync(join(root,'pipetools/js/iso3d/renamed.js'));
  mkdirSync(join(root,'pipetools/vendor/rust-pipe-stress'),{recursive:true});
  assert.throws(()=>assertIsoModelEdition(root),/Forbidden Iso analysis asset/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
