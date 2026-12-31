// Tee sizes are ordered run × branch. These are query roles, never a mutation
// of the source's nominal NPS or inferred physical geometry.
export const TEE_TYPES=new Set(['TEE','TEE_STRAIGHT','TEE_REDUCING']);
export function nominalNpsNumber(value){
 const s=String(value??'').trim(),m=/^(\d+)\+(\d+)\/(\d+)$/.exec(s);
 return m&&Number(m[3])?Number(m[1])+Number(m[2])/Number(m[3]):/^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;
}
export function resolveTeeQuery(parsed){
 const f=parsed.filters;
 if(f.component!=='FITTING'||!TEE_TYPES.has(f.fittingType))return parsed;
 const parts=String(f.nps??'').split('x');
 if(parts.length!==2)return parsed;
 const [run,branch]=parts.map(nominalNpsNumber);
 const reject=message=>{parsed.conflicting=true;parsed.reviewConflict=false;parsed.warnings.push(message);};
 if(!(run>0&&branch>0)){reject('Tee sizes require positive run and branch NPS.');return parsed;}
 if(branch>run){reject('Tee sizes are run × branch; branch cannot exceed run. Correct the order explicitly.');return parsed;}
 if(run===branch&&f.fittingType==='TEE_REDUCING'){reject('A reducing tee needs a smaller branch than the run. Equal dimensions require an equal tee.');return parsed;}
 if(run!==branch&&f.fittingType==='TEE_STRAIGHT'){reject('An equal tee needs equal run and branch sizes. Use reducing tee for a smaller branch.');return parsed;}
 // Equal tee catalogue identities record a single nominal NPS.
 f.fittingType=run===branch?'TEE_STRAIGHT':'TEE_REDUCING';
 if(run===branch)f.nps=parts[0];
 return parsed;
}

// Labels only. Equal tee data has one nominal NPS for all three ports.
export function teeSizeRoles(row={}){
 const type=row.fittingType??row.subtype;
 const pretty=v=>String(v??'—').replace(/^0\+/,'').replaceAll('+',' ');
 if(type==='TEE_STRAIGHT'&&row.nps!=null)return {run:pretty(row.nps),branch:pretty(row.nps)};
 if(type==='TEE_REDUCING'){
  const pair=String(row.nps??'').split('x');
  const run=row.largeNps??pair[0],branch=row.smallNps??pair[1];
  if(run&&branch)return {run:pretty(run),branch:pretty(branch)};
 }
 return null;
}
