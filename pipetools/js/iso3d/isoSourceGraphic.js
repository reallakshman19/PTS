import {isoFlangeMatingFace} from '../../../src/iso3d/isoFlangeFace.js';
/** Read-only graphic evidence from the exact imported component and anchor identity. */
const cache=new WeakMap();
const upper=v=>String(v??'').trim().toUpperCase();
const byId=list=>new Map((list??[]).map(x=>[x.id,x]));
function index(source){
 let data=cache.get(source);
 if(!data){data={components:byId(source.graph?.components),segments:byId(source.graph?.segments),anchors:byId(source.graph?.anchors)};cache.set(source,data);}
 return data;
}
export function isoSourceGraphic(doc,piece){
 const source=doc?.sourceMap,meta=piece?.meta??{};
 const liveMating=meta.flangeMatingBasis==='valveFace'?isoFlangeMatingFace(piece):null;
 if(liveMating)return {subtype:upper(meta.subtype),endType:upper(meta.endType),flangeFace:liveMating.face,faceRole:liveMating.role,matingBasis:'valveFace'};
 if(!source||!meta.sourceComponentId||!meta.sourceSegmentId||!['VALVE','FLANGE'].includes(piece.type))return null;
 const i=index(source),c=i.components.get(meta.sourceComponentId),s=i.segments.get(meta.sourceSegmentId);
 if(!c||s?.componentId!==c.id||upper(c.normalizedType??c.type)!==upper(piece.type))return null;
 const subtype=upper(c.normalized?.subtype),live=upper(meta.subtype??meta.component?.subtype);
 if(subtype&&live&&subtype!==live)return null;
 const raw=c.rawAttributes??{},catalogue=raw['CATALOGUE-RECORD-ID']??raw.catalogueRecordId;
 if(catalogue&&meta.catalogRowId&&catalogue!==meta.catalogRowId)return null;
 // Require reciprocal current endpoint identity before projecting the original face.
 const ids=source.anchors??{},a=ids[s.startAnchorId],b=ids[s.endAnchorId];
 if(!a||!b||!(a===piece.startNodeId&&b===piece.endNodeId||a===piece.endNodeId&&b===piece.startNodeId))return null;
 const role=upper(raw.flangeMatingFace),matches=(c.anchorIds??[]).map(id=>i.anchors.get(id)).filter(a=>a&&upper(a.role)===role);
 const bound=matches.length===1&&role?ids[matches[0].id]:null;
 const flangeFace=bound===piece.startNodeId?'start':bound===piece.endNodeId?'end':null;
 return {subtype,endType:upper(c.normalized?.endType??raw.ENDTYPE),flangeFace,faceRole:flangeFace?role:null,matingBasis:flangeFace?'source':null};
}

/** Short source ports should not visually cover their physical component.
 * Hit radius stays unchanged in the canvas adapter; selected/supported nodes stay full size.
 */
export function isoCompactImportedPort(node,incident,projection){
 const p=projection.get(node.id);
 if(!p)return false;
 return incident.some(s=>{
  if(!s.meta?.sourceComponentId||!['VALVE','FLANGE','GASKET','REDUCER','OLET'].includes(s.type))return false;
  const q=projection.get(s.startNodeId===node.id?s.endNodeId:s.startNodeId);
  return q&&Math.hypot(q.x-p.x,q.y-p.y)<28;
 });
}
