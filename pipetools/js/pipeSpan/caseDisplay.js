// Case identifiers are part of the persisted/solver contract.
export const GRAVITY_SCOPE='Gravity-weight cases only. Hydrotest here means filled test weight, not pressure/hoop stress or a code load combination.';
export function gravityCaseLabel(name){return name==='HYDROTEST'?'HYDROTEST (weight only)':String(name??'—');}
