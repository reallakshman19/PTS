import { readFinite } from '../../validation/preSolveChecks.js';

export function tierElevationMm(settings, tier) {
  return readFinite(settings.tierElevations_mm?.[tier]) ?? (4600 + (tier - 1) * (readFinite(settings.tierDiff_mm) ?? 3000));
}

// Elevations are relative to the drawing's EL 0.000 m datum, not absolute site grade.
export function tierDatumDiagnostics(settings,count) {
  const diagnostics=[];
  for(let tier=1;tier<=count;tier++){
    const level=tierElevationMm(settings,tier);
    if(level<0)diagnostics.push({severity:'WARNING',code:'RACK_TIER_BELOW_DRAWING_DATUM',tier,message:`Tier ${tier} top of steel ${level} mm lies below drawing datum EL 0.000 m. Confirm the project datum and below-grade arrangement.`});
  }
  return diagnostics;
}
