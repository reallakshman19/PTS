import { rackPipeBearing } from './pipeBearing.js';
import { resolveSpacingRules } from './spacingRules.js';
import { outboardLine } from './rackColumnWidth.js';
import { readFinite } from '../../validation/preSolveChecks.js';

// Schematic straight-run cross section, in global Y/Z, not a route or swept-motion check.
function section(line) {
  const od = line.odMm;
  if (!Number.isFinite(od) || od <= 0 || !Number.isFinite(line.x_mm) || !Number.isFinite(line.y_mm)) return null;
  const bearing = rackPipeBearing(line.y_mm, od, line.insulationThk);
  return { y:line.x_mm,z:bearing.centerMm,radius:bearing.outsideRadiusMm,
    envelopeRadius:Math.max(bearing.outsideRadiusMm,(line.flangeOdMmResolved??0)/2) };
}

export function collectCrossTierClearance(layout, book, diagnostics) {
  const lines=layout.filter(line=>!line.isFutureSlot),pairs=[];
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
    const a=lines[i],b=lines[j];
    if(a.tier===b.tier)continue;
    const ids=[a.id,b.id],tiers=[a.tier,b.tier];
    const pair={lineIds:ids,tiers,basis:'SCHEMATIC_STATIC_YZ_PIPE_AND_INSULATION'};
    if(a.physicalRoute||b.physicalRoute){
      pairs.push({...pair,status:'ROUTE_REVIEW_REQUIRED'});continue;
    }
    if(outboardLine(a)||outboardLine(b)){pairs.push({...pair,status:'SUPPORT_REVIEW_REQUIRED'});continue;}
    const left=section(a),right=section(b);
    if(!left||!right){pairs.push({...pair,status:'UNAVAILABLE'});continue;}
    const distanceMm=Math.hypot(left.y-right.y,left.z-right.z);
    const clearanceMm=distanceMm-left.radius-right.radius;
    const envelopeClearanceMm=distanceMm-left.envelopeRadius-right.envelopeRadius;
    const requiredClearanceMm=resolveSpacingRules(book,a,b).values.clearanceMm;
    const label=`Cross-tier ${a.id} (T${a.tier}) / ${b.id} (T${b.tier})`;
    const fail=clearanceMm<requiredClearanceMm-1e-8;
    const potential=!fail&&envelopeClearanceMm<requiredClearanceMm-1e-8;
    const complete=[a,b].every(line=>readFinite(line.insulationThk)!==null&&readFinite(line.insulationThk)>=0&&!line.flangeMissing);
    const status=fail?'NOT_QUALIFIED':potential?'ENVELOPE_REVIEW_REQUIRED':!complete?'INPUT_REVIEW_REQUIRED':'SCREEN_CLEAR';
    pairs.push({...pair,status,distanceMm,clearanceMm,envelopeClearanceMm,requiredClearanceMm,centers:[[left.y,left.z],[right.y,right.z]],radiiMm:[left.radius,right.radius]});
    if(fail)diagnostics.push({severity:'ERROR',code:'RACK_CROSS_TIER_CLEARANCE',lineIds:ids,tiers,message:`${label}: static pipe/insulation clearance ${clearanceMm.toFixed(1)} mm < ${requiredClearanceMm.toFixed(1)} mm required.`});
    if(!complete&&!fail&&!potential)diagnostics.push({severity:'WARNING',code:'RACK_CROSS_TIER_INPUT_REVIEW',lineIds:ids,tiers,message:`${label}: insulation or flange dimensions incomplete; known-dimension clearance does not qualify this pair.`});
    if(potential)diagnostics.push({severity:'WARNING',code:'RACK_CROSS_TIER_ENVELOPE_REVIEW',lineIds:ids,tiers,message:`${label}: conservative flange envelope clearance ${envelopeClearanceMm.toFixed(1)} mm < ${requiredClearanceMm.toFixed(1)} mm. Verify actual flange stations; not a confirmed pipe clash.`});
  }
  if(pairs.some(pair=>pair.status==='ROUTE_REVIEW_REQUIRED'))diagnostics.push({severity:'WARNING',code:'RACK_CROSS_TIER_ROUTE_REVIEW',message:'Cross-tier pairs involving authored routes require Whole-rack analysis; schematic Y/Z does not qualify actual route clearance.'});
  if(pairs.some(pair=>pair.status==='SUPPORT_REVIEW_REQUIRED'))diagnostics.push({severity:'WARNING',code:'RACK_CROSS_TIER_SUPPORT_REVIEW',message:'Cross-tier cantilever pairs require Whole-rack analysis because actual support stations may alter centerline elevation; schematic tier elevation does not qualify their clearance.'});
  return pairs;
}
