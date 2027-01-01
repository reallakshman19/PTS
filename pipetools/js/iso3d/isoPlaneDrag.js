/** Existing world-axis snap, constrained to the explicitly selected drafting plane. */
import {createCameraBasis,screenDeltaToWorldAxis} from '../../../src/iso3d/isoCamera.js';
const normal={XY:2,XZ:1,YZ:0};
const axes=['+X','-X','+Y','-Y','+Z','-Z'];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
export function isoDragPlaneError(from,axis,plane='3D',elevationMm=0){
 if(plane==='3D')return null;
 const i=normal[plane];
 if(i===undefined||!Number.isFinite(elevationMm)||!from?.every(Number.isFinite))return 'Invalid working plane.';
 if(Math.abs(from[i]-elevationMm)>1e-3)return 'Start node is outside the active working plane.';
 if(axis&&axis!=='AUTO'&&axis.slice(-1)==='XYZ'[i])return 'Locked axis is normal to the active working plane.';
 return null;
}
export function resolveIsoPlaneDrag(dx,dy,camera,options,{from,plane='3D',elevationMm=0}={}){
 const error=isoDragPlaneError(from,options.lockedAxis,plane,elevationMm);
 if(error)return {snap:null,error};
 if(plane==='3D'||options.lockedAxis&&options.lockedAxis!=='AUTO')return {snap:screenDeltaToWorldAxis(dx,dy,camera,options),error:null};
 const basis=camera.basis??createCameraBasis(camera);
 let best=null,score=-Infinity;
 for(const axis of axes.filter(k=>k.slice(-1)!=='XYZ'[normal[plane]])){
  const s=screenDeltaToWorldAxis(dx,dy,camera,{...options,lockedAxis:axis});
  if(!s)continue;
  const sx=dot(s.dir,basis.right),sy=dot(s.dir,basis.up),p=Math.hypot(sx,sy);
  const q=(dx*sx-dy*sy)/p;
  if(q>score){best=s;score=q;}
 }
 return {snap:best,error:null};
}
