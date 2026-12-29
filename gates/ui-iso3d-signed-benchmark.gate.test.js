import {readFileSync} from 'node:fs';
import {prepareIsoRustModel} from '../pipetools/js/iso3d/isoRustCanonical.js';
import {solveIsoRustPrepared} from '../pipetools/js/iso3d/isoRustEngine.js';
import * as benchmark from '../pipetools/js/iso3d/signedBenchmark.js';
import {registerSignedBenchmarkFalsifiers} from './signedBenchmarkFalsifiers.js';
const L=2,doc={unit:'mm',nodes:[{id:'N1',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N2',x:L*1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:114.3,thickness:6,material:'A106 Gr B',meta:{modulusMPa:200000,explicitModulusOverride:true,poisson:.3,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}],history:{past:[],future:[]}};
const run=async()=>(await solveIsoRustPrepared(prepareIsoRustModel(doc,{accelerationMmS2:[0,0,-9806.65]},'W'),readFileSync(new URL('../pipetools/vendor/rust-pipe-stress/wasm-pkg-seq/fea_kernel_rs_bg.wasm',import.meta.url)))).receipt;
registerSignedBenchmarkFalsifiers({...benchmark,run,L,root:'N1',tip:'N2',member:'S1'});
