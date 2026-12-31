import { rackEnvelopeWidth } from './clearance.js';

// The inboard envelope percentage refers to the unreserved row span, including
// inter-pipe spacing. The slot is an actual interval and never changes manual Y.
export function placeEnvelopeReserve(row, settings, fraction, tier, elevation) {
  if(!row.length||!(fraction>0))return row;
  const extents=items=>rackEnvelopeWidth(items,settings).tiers[0];
  const bounds=extents(row);
  const width=(bounds?.occupiedWidthMm??0)*fraction;
  if(!(width>0)||!Number.isFinite(width))return row;
  const manual=row.some(line=>line.manualPosition);
  let placed=row, start=bounds.right;
  if(!manual){
    const split=Math.ceil(row.length/2);
    placed=row.map((line,i)=>({...line,x_mm:line.x_mm+(i<split?-width/2:width/2)}));
    start=extents(placed.slice(0,split)).right;
    const right=extents(placed.slice(split));
    if(right&&start+width>right.left+1e-8){
      // Hardware may project into the nominal center gap. Put the unshifted
      // row's reservation beyond its actual envelope instead of overlapping it.
      placed=row.map(line=>({...line,x_mm:line.x_mm-width/2}));
      start=extents(placed).right;
    }
  }
  return [...placed,{id:`FUTURE_${tier}`,tier,isFutureSlot:true,gapWidth_mm:width,x_mm:start+width/2,y_mm:elevation,reserveBasis:'PERCENT_UNRESERVED_INBOARD_ENVELOPE',reservePercent:fraction*100}];
}
