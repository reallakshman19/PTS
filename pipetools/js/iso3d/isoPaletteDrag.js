/** Native CAD palette drag is a preview/selection only. No external payload can author geometry. */
import {hitAtCanvasEvent} from './isoCanvasHit.js';
import {isRigidIsoSegment} from '../../../src/iso3d/isoGeometryActions.js';
import {selectIsoCanvasTarget} from './isoCanvasGestureActions.js';
import {beginIsoPlacement,dispatchIsoCanvasCommand} from './isoPlacementControls.js';
import {getIsoCanvasViewport} from './isoCanvasRenderer.js';
const MIME='application/x-pipetools-iso-palette';
const active=new WeakMap();
const INLINE=['VALVE','FLANGE','REDUCER'],JUNCTION=['ELBOW','TEE','OLET'];
const allowed=[...INLINE,...JUNCTION,'SUPPORT'];
const reject=label=>({ok:false,label});
export function isoPaletteDropIntent(iso,type,hit){
 if(!iso.editMode||!allowed.includes(type))return reject('Enable Edit Mode and choose a palette tool.');
 if(!hit||hit.kind==='overlap')return reject('Ambiguous target — zoom or use the context chooser.');
 if(type==='SUPPORT'&&hit.node&&['node','junction','support'].includes(hit.kind))return {ok:true,kind:'support',label:'Review supports at '+hit.node.id};
 if(INLINE.includes(type)&&hit.kind==='segment'&&hit.seg?.type==='PIPE'&&!hit.seg.meta?.arc&&!isRigidIsoSegment(hit.seg))
  return {ok:true,kind:'inline',label:'Preview '+type.toLowerCase()+' on '+hit.seg.id};
 if(JUNCTION.includes(type)&&hit.node&&['node','junction'].includes(hit.kind))return {ok:true,kind:'node',label:'Preview '+type.toLowerCase()+' at '+hit.node.id};
 return reject(INLINE.includes(type)?'Drop on a straight pipe.':'Drop on an explicit node.');
}
export function bindIsoPaletteSources(host,state){
 const doc=host.ownerDocument;
 for(const button of host.querySelectorAll('[data-iso-comp],[data-iso-mode="SUPPORT"]')){
  const type=button.dataset.isoComp??'SUPPORT';
  if(!allowed.includes(type))continue;
  button.draggable=!button.disabled;
  button.title=button.disabled?'Enable Edit Mode':'Click to select, or drag to an eligible canvas target';
  button.ondragstart=e=>{
   if(!e.isTrusted||!state.iso3d.editMode||button.disabled||!e.dataTransfer){e.preventDefault();return;}
   const token=crypto.getRandomValues(new Uint32Array(4)).join('-'),{nodes,segments}=state.iso3d.doc;
   active.set(doc,{token,type,state,nodes,segments,started:performance.now()});
   e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(MIME,token);
  };
  button.ondragend=()=>{active.delete(doc);for(const hint of doc.querySelectorAll('[data-iso-palette-drop]'))hint.hidden=true;};
 }
}
export function bindIsoPaletteDrop(canvas,state,rerender){
 const doc=canvas.ownerDocument,hint=doc.createElement('output');hint.className='iso-palette-drop';hint.dataset.isoPaletteDrop='';hint.hidden=true;canvas.append(hint);
 const valid=e=>{
  const d=active.get(doc),iso=state.iso3d;
  return e.isTrusted&&d?.state===state&&performance.now()-d.started<30000&&iso.editMode&&d.nodes===iso.doc.nodes&&d.segments===iso.doc.segments&&e.dataTransfer?.types.includes(MIME)?d:null;
 };
 const intent=(e,d)=>{
  const picked=hitAtCanvasEvent(canvas,()=>({iso:state.iso3d,proj:canvas._isoProj}),e),hit=picked?.hit;
  return {hit,...isoPaletteDropIntent(state.iso3d,d.type,hit)};
 };
 canvas.addEventListener('dragover',e=>{
  const d=valid(e);if(!d)return;
  const p=intent(e,d);e.preventDefault();e.dataTransfer.dropEffect=p.ok?'copy':'none';
  hint.hidden=false;hint.dataset.blocked=String(!p.ok);hint.textContent=p.label;
 });
 canvas.addEventListener('dragleave',e=>{if(!(e.relatedTarget instanceof Node)||!canvas.contains(e.relatedTarget))hint.hidden=true;});
 canvas.addEventListener('drop',e=>{
  const d=valid(e);if(!d)return;
  e.preventDefault();hint.hidden=true;active.delete(doc);
  if(e.dataTransfer.getData(MIME)!==d.token)return;
  const p=intent(e,d);if(!p.ok)return;
  state.iso3d={...selectIsoCanvasTarget(state.iso3d,p.hit),tieExisting:false};
  if(p.kind==='support'){state.iso3d={...state.iso3d,toolMode:'SUPPORT',drawToolArmed:false};return dispatchIsoCanvasCommand(state,p.hit,'addSupport',getIsoCanvasViewport(canvas),rerender);}
  state.iso3d={...state.iso3d,drawType:d.type,toolMode:'FITTING',drawToolArmed:true};
  const target=p.kind==='inline'?{kind:'inline',type:d.type,segmentId:p.hit.seg.id,snap:'centre'}:{kind:'node',type:d.type,nodeId:p.hit.node.id};
  beginIsoPlacement(state,target,rerender);
 });
}
