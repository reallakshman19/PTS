import {circularCenterline} from '../../../src/engine/frame/circularCenterline.js';
const bendTypes=new Set(['ELBOW','BEND','ARC']);
/** Authored geometry coverage only: neither a solver status nor SIF/code qualification. */
export function fittingGeometryBasis(geometry){
 const nodes=new Map((geometry?.nodes??[]).map(n=>[n.id,n])),records=[];
 for(const member of geometry?.segments??[]){
  const type=String(member.type??'').toUpperCase(),arc=member.meta?.arc;
  if(!bendTypes.has(type)&&!arc)continue;
  const a=nodes.get(member.startNodeId),b=nodes.get(member.endNodeId),start=a&&[a.x,a.y,a.z],end=b&&[b.x,b.y,b.z];
  const actual=start&&end&&circularCenterline(start,end,arc);
  if(actual){records.push({id:member.id,type,status:'DECLARED_ARC',radiusMm:actual.radiusMm,sweepRad:actual.sweepRad,message:member.id+': declared circular arc geometry; fitting flexibility, SIF and code qualification are separate.'});continue;}
  const chordMm=start&&end&&[...start,...end].every(Number.isFinite)?Math.hypot(...end.map((v,i)=>v-start[i])):null;
  records.push({id:member.id,type,status:'UNQUALIFIED',chordMm,message:member.id+': '+type+' schematic endpoint chord'+(chordMm!==null?' ('+chordMm.toFixed(1)+' mm)':'')+'; '+(arc?'invalid':'missing')+' circular arc geometry. Not a qualified physical fitting or validated SIF.'});
 }
 return {status:records.some(r=>r.status==='UNQUALIFIED')?'UNQUALIFIED':records.length?'DECLARED_ARCS':'NOT_APPLICABLE',records};
}
export const fittingGeometryWarnings=basis=>(basis?.records??[]).filter(r=>r.status==='UNQUALIFIED').map(r=>r.message);
