/** Explicit physical flange mating-end identity; no inference from axis or neighbour type. */
export function isoFlangeMatingFace(seg) {
  const nodeId=seg?.meta?.flangeMatingNodeId;
  if(seg?.type!=='FLANGE'||typeof nodeId!=='string'||!nodeId||seg.startNodeId===seg.endNodeId)return null;
  if(nodeId===seg.startNodeId)return {nodeId,face:'start',role:'EP1'};
  if(nodeId===seg.endNodeId)return {nodeId,face:'end',role:'EP2'};
  return null;
}

/** A source role is authoritative only when exactly one of this component's two endpoints matches it. */
export function isoSourceFlangeMatingMeta(component,source,anchorById,startNodeId,endNodeId) {
  const role=String(component?.rawAttributes?.flangeMatingFace??'').trim().toUpperCase();
  if(!['EP1','EP2'].includes(role))return {};
  const ends=[[source.startAnchorId,startNodeId],[source.endAnchorId,endNodeId]].filter(([id])=>{
    const anchor=anchorById.get(id);
    return anchor?.componentId===component.id&&String(anchor.role??'').toUpperCase()===role;
  });
  return ends.length===1?{flangeMatingNodeId:ends[0][1],flangeMatingBasis:'source'}:{};
}
