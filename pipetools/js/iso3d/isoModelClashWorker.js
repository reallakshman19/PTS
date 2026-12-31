import {isoReviewPhysicalClashes} from '../../../src/iso3d/isoReviewClashes.js';
globalThis.addEventListener('message',event=>{
  try{
    const {doc,required,componentRows}=event.data;
    // The modelling edition cannot accept displacement results.
    globalThis.postMessage({report:isoReviewPhysicalClashes(doc,null,required,componentRows)});
  }catch(error){globalThis.postMessage({error:error.message});}
});
