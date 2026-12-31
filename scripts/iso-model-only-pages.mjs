import {existsSync,readFileSync,rmSync,readdirSync,statSync} from 'node:fs';
import path from 'node:path';
const scoped = rel=>rel.startsWith('pipetools/js/iso3d/')||rel.startsWith('src/iso3d/');
const isJs = rel=>/\.(?:js|mjs)$/i.test(rel);
const excludedRoots=['pipetools/vendor/rust-pipe-stress','src/iso3d/cii14/native-cyclic','src/iso3d/precision-solvers'];
const dispatchName=rel=>/^pipetools\/js\/iso3d\/(?:isoSolve(?:Job|Worker)|isoSolverPanel|isoRust(?:Run|Engine|Panel|Compare)|isoCii.*(?:ReferenceView|ReferenceWorker|AutoWorker)|isoCyclicBilinear(?:View|Worker))\.js$/.test(rel)
  || /^src\/iso3d\/(?:isoSolverCompiler|solvers\/isoSolverRegistry)\.js$/.test(rel);
const excluded=rel=>excludedRoots.some(root=>rel===root||rel.startsWith(root+'/'))||dispatchName(rel);
function files(root,dir=''){
  return readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{
    const rel=path.posix.join(dir,e.name);
    return e.isDirectory()?files(root,rel):e.isFile()?[rel]:[];
  });
}
// Traverse every published non-Iso JS root and the app entry; preserve shared
// model validation, source parsing, catalog, PDF and geometry-only workers.
export function pruneIsoModelEdition(repo,dest,{moduleSpecs,resolveLocal}){
  for(const root of excludedRoots)rmSync(path.join(dest,root),{recursive:true,force:true});
  const initial=files(dest),queue=initial.filter(rel=>isJs(rel)&&!scoped(rel)),seen=new Set();
  queue.push('pipetools/js/app.js');
  for(let i=0;i<queue.length;i++){
    const rel=queue[i];if(seen.has(rel))continue;seen.add(rel);
    if(excluded(rel))throw Error('Model edition has reachable analysis dispatch: '+rel);
    const source=existsSync(path.join(dest,rel))?path.join(dest,rel):path.join(repo,rel);
    if(!existsSync(source)||!statSync(source).isFile())continue;
    const code=readFileSync(source,'utf8');
    for(const spec of moduleSpecs(code,rel)){
      if(!spec.startsWith('.'))continue;
      const target=resolveLocal(rel,spec,true);
      if(target&&isJs(target))queue.push(target);
    }
  }
  const removed=[];
  for(const rel of initial){
    if(scoped(rel)&&isJs(rel)&&!seen.has(rel)){rmSync(path.join(dest,rel),{force:true});removed.push(rel);}
  }
  assertIsoModelEdition(dest);
  return {retainedIsoJs:[...seen].filter(scoped).length,removedIsoJs:removed.length};
}
// Independent negative package gate, also applied to --verify. Reject all
// executable Iso analysis entrypoints even when unreachable.
export function assertIsoModelEdition(dest){
  for(const root of excludedRoots)if(existsSync(path.join(dest,root)))throw Error('Forbidden Iso analysis asset: '+root);
  for(const rel of files(dest).filter(scoped)){
    if(dispatchName(rel))throw Error('Forbidden Iso analysis dispatch: '+rel);
    if(!isJs(rel))continue;
    const text=readFileSync(path.join(dest,rel),'utf8');
    if(/\b(?:createIso3dEngine|runIsoSolver|startIsoSolveJob|createPrecisionReferenceEngine)\s*\(|\.runSolver\s*\(/.test(text))
      throw Error('Forbidden Iso analysis call: '+rel);
    if(/new\s+Worker\s*\(/.test(text)&&!['pipetools/js/iso3d/isoPdfExport.js','pipetools/js/iso3d/isoModelReviewPanel.js'].includes(rel))
      throw Error('Unexpected Iso worker constructor: '+rel);
  }
}
