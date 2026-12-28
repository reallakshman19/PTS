import {createIso3dEngine} from '../../../src/iso3d/solvers/isoSolverRegistry.js';
import {runBilinearWReference} from '../../../src/iso3d/cii14/ciiBilinearWReferenceRun.js';
self.onmessage=async e=>{try{self.postMessage({ok:true,receipt:await runBilinearWReference(e.data,createIso3dEngine())});}catch(error){self.postMessage({ok:false,message:String(error.message??error)});}};
