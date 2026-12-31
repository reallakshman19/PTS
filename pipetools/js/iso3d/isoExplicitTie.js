/** Explicit endpoint identity only; no spatial merge, fabricated node or solver input. */
import { isoScreenCandidates } from './isoScreenPickIndex.js';

const EPS=1e-3;
const pos=n=>[n.x,n.y,n.z];
const reject=error=>({ok:false,error});

export function planIsoExplicitTie(doc,fromId,targetId,lockedAxis='AUTO',plane='3D',elevationMm=0){
  const from=doc.nodes.find(n=>n.id===fromId),target=doc.nodes.find(n=>n.id===targetId);
  if(!from||!target||fromId===targetId)return reject('Choose a different existing node.');
  const a=pos(from),b=pos(target),delta=b.map((v,i)=>v-a[i]);
  if(!delta.every(Number.isFinite))return reject('Non-finite endpoint coordinates.');
  if(plane!=='3D'){
    const normal={XY:2,XZ:1,YZ:0}[plane];
    if(normal===undefined||!Number.isFinite(elevationMm)||Math.abs(a[normal]-elevationMm)>EPS||Math.abs(b[normal]-elevationMm)>EPS)
      return reject('Endpoints are outside the active working plane.');
  }
  const axes=delta.map((v,i)=>Math.abs(v)>EPS?i:-1).filter(i=>i>=0);
  if(axes.length!==1)return reject(axes.length?'Target is not on a cardinal axis.':'Coincident endpoints cannot be tied.');
  const i=axes[0],axis=(delta[i]>0?'+':'-')+'XYZ'[i],lengthMm=Math.abs(delta[i]);
  if(lockedAxis!=='AUTO'&&axis!==lockedAxis)return reject('Target conflicts with the locked axis.');
  if(doc.segments.some(s=>s.startNodeId===fromId&&s.endNodeId===targetId||s.startNodeId===targetId&&s.endNodeId===fromId))
    return reject('These endpoints already share a member.');
  return {ok:true,fromNodeId:fromId,connectToNodeId:targetId,from:a,to:b,axis,lengthMm};
}

export function previewIsoExplicitTie(doc,proj,fromNode,pt,lockedAxis,touch=false,plane='3D',elevationMm=0){
  const radius=Math.min(24,(touch?20:14)*pt.viewScale);
  const close=isoScreenCandidates(proj,doc,pt.x,pt.y).nodes.filter(n=>{
    const p=proj.nodeProj.get(n.id);
    return n.id!==fromNode.id&&p&&Math.hypot(p.x-pt.x,p.y-pt.y)<=radius;
  });
  if(close.length!==1)return reject(close.length?'Ambiguous endpoint: zoom or change view.':'Point at an existing node to tie.');
  return planIsoExplicitTie(doc,fromNode.id,close[0].id,lockedAxis,plane,elevationMm);
}
