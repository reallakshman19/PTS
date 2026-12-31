import {isoGestureCommands,primaryIsoAction,selectIsoCanvasTarget} from './isoCanvasGestureActions.js';
import {beginIsoPlacement,dispatchIsoCanvasCommand} from './isoPlacementControls.js';
import {getIsoCanvasViewport} from './isoCanvasRenderer.js';
import {ISO_VIEW_PRESETS,fitCameraToPoints} from '../../../src/iso3d/isoCamera.js';
import {drawingPlane} from '../../../src/iso3d/isoDrawingAxes.js';
import {isRigidIsoSegment} from '../../../src/iso3d/isoGeometryActions.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const heading=hit=>hit.seg?`${hit.seg.id} · ${hit.seg.type}`:hit.kind==='support'?`${hit.node?.id} · ${ {rest:'Rest',guide:'Guide',stop:'Line stop'}[hit.role]??'Restraint'}`:hit.node?hit.kind==='junction'?`${hit.node.id} · Fitting`:`Node ${hit.node.id}`:'Isometric Canvas';
const danger=/^(remove|delete)/i;
export function isoContextPopupCommands(iso,hit){
 const ordinary=isoGestureCommands(iso,hit).map(([action,label])=>({action,label,destructive:danger.test(action)}));
 if(hit.kind==='canvas')return [...ordinary,...['ISO_NE','ISO_NW','PLAN_XY','ELEV_XZ'].map(key=>({action:'view:'+key,label:ISO_VIEW_PRESETS[key].label.replace(/(XY|XZ|YZ)$/,plane=>drawingPlane(plane,iso.drawingUpAxis))}))];
 if(iso.editMode&&hit.seg?.type==='PIPE'&&!hit.seg.meta?.arc&&!isRigidIsoSegment(hit.seg))return [...ordinary.filter(c=>!c.destructive),...['VALVE','FLANGE','REDUCER'].map(type=>({action:'insert:'+type,label:'Preview insert '+type.toLowerCase()})),...ordinary.filter(c=>c.destructive)];
 return ordinary;
}
export function renderIsoContextPopup(host,state,rerender){
 const popup=host.querySelector('[data-iso-context-menu]'),canvas=host.querySelector('#iso3d-canvas-host');if(!popup||!canvas)return false;
 const iso=state.iso3d,hit=iso.gestureContext,anchor=canvas._isoContextAnchor;
 const close=(focus)=>{canvas._isoContextAnchor=null;popup.hidden=true;if(state.iso3d.gestureContext){state.iso3d={...state.iso3d,gestureContext:null};rerender();}if(focus)canvas.focus({preventScroll:true});};
 if(!hit||!anchor){popup.hidden=true;canvas._isoContextAnchor=null;return false;}
 popup._isoContextClose=close;
 const choices=hit.choices;
 const markup=`<header><strong>${esc(choices?'Choose target':heading(hit))}</strong><button type="button" class="iso-ctx-close" data-iso-context-close aria-label="Close context menu">×</button></header>${choices?choices.map((c,i)=>`<button type="button" role="menuitem" data-iso-context-choice="${i}" data-iso-choose-target="${i}">${esc(heading(c))}</button>`).join(''):isoContextPopupCommands(iso,hit).map(c=>`<button type="button" role="menuitem" class="${c.destructive?'is-danger':''}" data-iso-context-action="${esc(c.action)}" ${c.action.includes(':')?'':`data-iso-canvas-command="${esc(c.action)}"`}>${esc(c.label)}</button>`).join('')}`;
 const opened=popup.hidden;popup.hidden=false;
 if(popup._isoContextMarkup!==markup){popup._isoContextMarkup=markup;popup.innerHTML=markup;}
 const bounds=popup.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(anchor.x+6,window.innerWidth-bounds.width-8))+'px';popup.style.top=Math.max(8,Math.min(anchor.y+6,window.innerHeight-bounds.height-8))+'px';
 popup.onclick=e=>{const b=e.target.closest('button');if(!b)return;const active=state.iso3d.gestureContext;if(!active){close(false);return;}
  if(b.hasAttribute('data-iso-context-close'))return close(true);
  if(b.dataset.isoContextChoice!==undefined){const choice=active.choices?.[Number(b.dataset.isoContextChoice)];if(choice){canvas._isoContextAnchor=null;dispatchIsoCanvasCommand(state,choice,primaryIsoAction(state.iso3d,choice),getIsoCanvasViewport(canvas),rerender);}return;}
  if(b.dataset.isoContextAction){const action=b.dataset.isoContextAction;
   if(!isoContextPopupCommands(state.iso3d,active).some(c=>c.action===action))return;
   canvas._isoContextAnchor=null;
   if(action.startsWith('insert:')){state.iso3d=selectIsoCanvasTarget(state.iso3d,active);return beginIsoPlacement(state,{kind:'inline',type:action.slice(7),segmentId:active.seg.id,snap:'centre'},rerender);}
   if(action.startsWith('view:')){const s=state.iso3d,preset=ISO_VIEW_PRESETS[action.slice(5)],points=(canvas._isoRenderNodes??s.doc.nodes).map(n=>[n.x,n.y,n.z]);state.iso3d={...s,gestureContext:null,camera:fitCameraToPoints(points,{...s.camera,yawDeg:preset.yawDeg,pitchDeg:preset.pitchDeg},getIsoCanvasViewport(canvas))};return rerender();}
   dispatchIsoCanvasCommand(state,active,action,getIsoCanvasViewport(canvas),rerender);
  }
 };
 popup.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;e.preventDefault();const buttons=[...popup.querySelectorAll('[role="menuitem"]')];if(!buttons.length)return;const at=buttons.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus({preventScroll:true});};
 if(!popup._isoContextLifecycle){const life=new AbortController();popup._isoContextLifecycle=life;
  document.addEventListener('click',event=>{if(!popup.hidden&&!popup.contains(event.target))popup._isoContextClose(false);},{signal:life.signal});
  document.addEventListener('keydown',event=>{if(!popup.hidden&&event.key==='Escape'&&!popup.contains(event.target)){event.preventDefault();event.stopPropagation();close(true);}},{capture:true,signal:life.signal});
  canvas._isoDisposeContext=()=>life.abort();
 }
 if(opened)popup.querySelector('[role="menuitem"]')?.focus({preventScroll:true});
 return true;
}
