// Historical site IDs remain serialized and used for lookup. Do not imply
// that the initial two-way vertical support is a six-DOF pipe anchor.
export function supportDisplayId(id){return String(id??'').replace(/^(S\d+) \(Anchor\)$/,'$1');}
export function supportVerticalLabel(s={}){return s.stiffnessNPerMm!=null?(s.twoWay?'Two-way vertical spring':'One-way vertical spring'):(s.twoWay?'Two-way vertical':'One-way vertical bearing');}
export function supportDofLabel(s={}){
 return [supportVerticalLabel(s),s.fixedRotation?'Rotation fixed':'Rotation free',s.axialFixed?'Axially fixed':'Axial free',s.lateralRestraint==='PIN'?'Lateral translation restrained':s.lateralRestraint==='FREE'?'Lateral free':'Lateral undeclared'].join(' · ');
}
export const supportDisplayLabel=s=>supportDisplayId(s?.siteId)+' — '+supportVerticalLabel(s);
export function supportDisplayMessage(s){return String(s??'').replace(/\b(S\d+) \(Anchor\)/g,'$1');}
