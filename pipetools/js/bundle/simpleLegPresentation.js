// Presentation-only stable route-leg identity. Length is the entered leg
// centerline-to-corner length, not a shortened tangent or developed elbow.
export function activeSimpleLegId(state) {
  return state.simpSegments.some(seg=>seg.id===state.simpActiveLegId)?state.simpActiveLegId:state.simpSegments[0]?.id??null;
}
export function simpleLegDescriptors(state) {
  const unit=state.units==='Imperial'?'ft':'m';
  return state.simpSegments.map((seg,index)=>{
    const axis=/^-?[XYZ]$/.test(seg.axis)?(seg.axis.startsWith('-')?seg.axis:'+'+seg.axis):'—';
    const len=Number.isFinite(seg.len)?Number(seg.len.toPrecision(7)):'—';
    return {id:seg.id,tag:'L'+(index+1),label:'Leg '+(index+1),axis,len,unit,terminal:index===state.simpSegments.length-1};
  });
}
