import {parseFlangeCsv,explodeFlangeRows} from './flangeCatalog.js';
export const slipOnClasses=[150,300,400,600,900,1500,2500];
const required=['dn','flangeOdMm','flangeThicknessMm','rfDiaMm','rfHeightMm','pcdMm','boltCount','isoBoltSizeMm','hubXMm','weldDiaMm','soBoreMm','weightKg'];
// Scope: original metric Flg tables, explicit SO bore and SO mass, raised face.
// Generic RTJ columns alone do not establish a new SO RTJ construction.
export function slipOnRfQualified(r){
 return r.subtype==='SO'&&r.facing==='RF'&&required.every(k=>Number.isFinite(r[k])&&r[k]>0)&&
  Number.isInteger(r.boltCount)&&Boolean(r.boltSizeUnc)&&
  r.weldDiaMm<r.soBoreMm&&r.soBoreMm<r.hubXMm&&r.hubXMm<r.flangeOdMm&&
  r.soBoreMm<r.rfDiaMm&&r.rfDiaMm<r.pcdMm&&r.pcdMm<r.flangeOdMm;
}
export function buildSlipOnFlanges(read,existingIds){
 const rows=[],coverage=[];
 for(const cls of slipOnClasses){
  const source='docs/Pipedata/Database/Flan/Flg'+cls+'.csv';
  const candidates=explodeFlangeRows(parseFlangeCsv(read(source),source)).filter(r=>r.subtype==='SO');
  const accepted=candidates.filter(slipOnRfQualified),fresh=accepted.filter(r=>!existingIds.has(r.id));
  rows.push(...fresh.map(r=>({...r,datasetVersion:'pipedata-db/2026.12.t1-03',dataStatus:'READY'})));
  coverage.push({classRating:cls,sourceRows:candidates.length,qualifiedRf:accepted.length,alreadyPresent:accepted.length-fresh.length,promoted:fresh.length,held:candidates.length-accepted.length});
 }
 return {schema:'pipedata-normalized-flanges/v1',datasetVersion:'pipedata-db/2026.12.t1-03',scope:'Source-table RF SO records; not current-edition design certification. Missing SO bore/weight or incompatible geometry held. No new RTJ records inferred.',coverage,rows};
}
