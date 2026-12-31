// Presentation only. A nominal equivalent-stress screen is not a code assessment.
const finite=Number.isFinite;
const positive=v=>finite(v)&&v>0;
export const screenAllowableMPa=psi=>positive(psi)?psi*.006894757293168:null;
export function nominalRouteScreen(res,stress,allowPsi,source,aggregateStatus,geometryUnqualified=false){
 const stressMPa=finite(stress)&&stress>=0?stress:null,allowableMPa=screenAllowableMPa(allowPsi);
 const ratio=stressMPa!==null&&allowableMPa!==null?stressMPa/allowableMPa:null;
 const status=res?.status??'NOT_ASSESSED';
 const complete=status==='CALCULATED'&&(!aggregateStatus||aggregateStatus==='CALCULATED')&&res?.results?.thermalLoadBasis!=='MECHANICAL_ONLY_MISSING_THERMAL';
 const assessed=complete&&!geometryUnqualified&&ratio!==null&&Boolean(source);
 const basis=source||'No identified nominal screening input';
 const diagnostic=ratio===null?'nominal screen unavailable':(assessed?'nominal screen ':'diagnostic nominal ratio ')+(ratio*100).toFixed(1)+'% against '+allowableMPa.toFixed(2)+' MPa ('+basis+')';
 return {status,assessed,ratio,stroke:!assessed?'#64748b':ratio>=1?'#ef4444':ratio>=.75?'#f59e0b':'#38bdf8',text:diagnostic+' · '+status+(aggregateStatus&&aggregateStatus!==status?' / parent '+aggregateStatus:'')+(geometryUnqualified?' · fitting geometry UNQUALIFIED':'')+' · code utilization not assessed'};
}
