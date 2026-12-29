/** Optional standalone app compiler + actual vendored WASM scale diagnostics. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareIsoRustModel } from '../pipetools/js/iso3d/isoRustCanonical.js';
import { solveIsoRustPrepared } from '../pipetools/js/iso3d/isoRustEngine.js';
const count=Number(process.argv[2]??1000);
assert.ok([1000,5000,10000].includes(count),'Choose 1000 / 5000 / 10000');
const lengthMm=10000,L=lengthMm/1000,D=.1143,t=.006,d=D-2*t,A=Math.PI/4*(D*D-d*d),I=Math.PI/64*(D**4-d**4),metal=7850,E=200e9,w=A*metal*9.80665;
const nodes=Array.from({length:count+1},(_,i)=>({id:'N'+i,x:i*lengthMm/count,y:0,z:0,restraint:i?'FREE':'ANCHOR'}));
const segments=Array.from({length:count},(_,i)=>({id:'S'+i,type:'PIPE',startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:D*1000,thickness:t*1000,material:'EXPLICIT_COLD_SCALE',meta:{modulusMPa:200000,explicitModulusOverride:true,poisson:.3,densityKgM3:metal,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}));
const start=performance.now();
const prepared=prepareIsoRustModel({unit:'mm',nodes,segments},{accelerationMmS2:[0,0,-9806.65]},'W');
const compileMs=performance.now()-start;
const b=readFileSync(new URL('../pipetools/vendor/rust-pipe-stress/wasm-pkg-seq/fea_kernel_rs_bg.wasm',import.meta.url));
const solveStart=performance.now(),{result}=await solveIsoRustPrepared(prepared,b),solveMs=performance.now()-solveStart;
const c=result.caseResults[0],tip=c.nodeDofs.at(-1)[1],expected=-w*L**4/(8*E*I),relative=Math.abs((tip-expected)/expected);
console.log(JSON.stringify({count,dofCount:result.dofCount,compileMs,solveMs,tipM:tip,expectedM:expected,relative,forceRelative:c.equilibrium.forceRelative,momentRelative:c.equilibrium.momentRelative,rssBytes:process.memoryUsage().rss,accepted:result.caseHistory.filter(x=>x.accepted).length,rejected:result.caseHistory.filter(x=>!x.accepted).length}));
assert.ok(relative<1e-6);
