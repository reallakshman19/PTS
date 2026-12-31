import {calculatePipeSpan} from './calculate.js';
import {npsPart} from '../pipespecFilters.js';
import {GRAVITY_CASES} from './spanAnalysis.js';
const positive=x=>Number.isFinite(x)&&x>0;
export function parseBatchRows(text){
 return String(text??'').split(/\n/).filter(x=>x.trim()).map((line,index)=>{
  const [nps,schedule,service,rawDensity,...extra]=line.split(',').map(x=>x.trim()),n=npsPart(nps),density=rawDensity?Number(rawDensity):null;
  const valid=positive(n)&&!!schedule&&['WATER','VAPOUR','CUSTOM'].includes(service)&&!extra.length&&(service!=='CUSTOM'||positive(density));
  return {index,nps:n,rawNps:nps,schedule,service,density,valid,raw:line};
 });
}
export function assessBatchRow(input,assets,row,source){
 if(!row.valid||!positive(row.nps)||!['DB','LEGACY'].includes(source))return {...row,status:'UNDEFINED',cases:[],warnings:['Enter NPS,schedule,WATER/VAPOUR/CUSTOM[,custom density kg/m³] and catalogue source.']};
 // Exclude nearby numerical aliases before DB lookup; source is never substituted.
 const exactAssets=source==='DB'?{...assets,pipeRows:(assets?.pipeRows??[]).filter(r=>npsPart(r.nps)===row.nps)}:assets;
 const cases=GRAVITY_CASES.map(name=>{
  const x=calculatePipeSpan({...input,customRow:null,nps:row.nps,schedule:row.schedule,service:row.service,customFluidDensityKgM3:row.density,geometrySource:source,gravityCase:name,fitCases:{}},undefined,exactAssets);
  return {name,status:x.status,odMm:x.row?.odMm??null,wallMm:x.row?.thicknessMm??null,spacingM:x.governingSpanM??null,sizingQualification:x.sizingQualification??'UNAVAILABLE',qmsReferenceStatus:x.qmsReferenceStatus??'UNAVAILABLE',weightNPerM:x.engineering?.totalWeightNPerM??null,sourceId:x.row?.sourceId??null,warnings:x.warnings??[]};
 });
 const known=cases.filter(x=>positive(x.spacingM)),governing=known.length?known.reduce((a,b)=>b.spacingM<a.spacingM?b:a):null;
 return {...row,cases,governing,status:!known.length?'UNDEFINED':known.length===cases.length?'CALCULATED':'PARTIAL',warnings:cases.flatMap(x=>x.warnings.map(w=>x.name+': '+w))};
}
