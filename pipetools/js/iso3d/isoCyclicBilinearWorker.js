import {createPrecisionReferenceEngine} from '../../../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {nextFrictionReference} from '../../../src/iso3d/solvers/engine/frame/finiteFriction.js';
import {runCyclicBilinearFrame} from '../../../src/iso3d/cii14/cyclicBilinearFrame.js';
self.onmessage=async e=>{
 try{
  const engine=createPrecisionReferenceEngine();
  const receipt=await runCyclicBilinearFrame(e.data,{solveTrial:q=>{const result=engine.runSolver(q.methodId,q.input);return {status:result.status,result};},nextContactReference:nextFrictionReference});
  self.postMessage({ok:true,receipt});
 }catch(error){self.postMessage({ok:false,message:String(error.message??error)});}
};
