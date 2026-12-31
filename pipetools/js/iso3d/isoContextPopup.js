import {isoGestureCommands,primaryIsoAction,selectIsoCanvasTarget} from './isoCanvasGestureActions.js';
import {beginIsoPlacement,dispatchIsoCanvasCommand} from './isoPlacementControls.js';
import {getIsoCanvasViewport} from './isoCanvasRenderer.js';
import {ISO_VIEW_PRESETS,fitCameraToPoints} from '../../../src/iso3d/isoCamera.js';
import {drawingPlane} from '../../../src/iso3d/isoDrawingAxes.js';
import {chooseIsoDrawTool} from './isoBottomActions.js';
import {isRigidIsoSegment} from '../../../src/iso3d/isoGeometryActions.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const heading=hit=>hit.seg?`${hit.seg.id} · ${hit.seg.type}`:hit.kind==='support'?`${hit.node?.id} · ${ {rest:'Rest',guide:'Guide',stop:'Line stop'}[hit.role]??'Restraint'}`:hit.node?hit.kind==='junction'?`${hit.node.id} · Fitting`:`Node ${hit.node.id}`:'Isometric Canvas';
const danger=/^(remove|delete)/i;
export function isoContextPopupCommands(iso,hit){
 const ordinary=isoGestureCommands(iso,hit).map(([action,label])=>({action,label,destructive:danger.test(action)}));
 if(iso.editMode&&hit.kind==='node'&&hit.node&&!iso.overlay?.nts)ordinary.push({action:'tie:node',label:'Tie from this node'});
 if(hit.kind==='canvas')return [...ordinary,...['ISO_NE','ISO_NW','PLAN_XY','ELEV_XZ'].map(key=>({action:'view:'+key,label:ISO_VIEW_PRESETS[key].label.replace(/(XY|XZ|YZ)$/,plane=>drawingPlane(plane,iso.drawingUpAxis))}))];
 if(iso.editMode&&hit.seg?.type==='PIPE'&&!hit.seg.meta?.arc&&!isRigidIsoSegment(hit.seg))return [...ordinary.filter(c=>!c.destructive),...['VALVE','FLANGE','REDUCER'].map(type=>({action:'insert:'+type,label:'Preview insert '+type.toLowerCase()})),...ordinary.filter(c=>c.destructive)];
 return ordinary;
}
const groupNames=['Properties & inputs','Route & geometry','Components','Restraints','View','Remove'];
const glyphs=[
 '<rect x="4" y="3" width="12" height="14" rx="2"/><path d="M7 7h6M7 10h6M7 13h4"/>',
 '<path d="M4 15h5V5h7"/><circle cx="4" cy="15" r="1.5"/><circle cx="16" cy="5" r="1.5"/>',
 '<path d="M2 10h3l5-4v8l5-4h3M5 6v8M15 6v8"/>',
 '<path d="M3 5h14M10 5v5l-5 5h10l-5-5M3 17h14"/>',
 '<path d="m10 2 7 4v8l-7 4-7-4V6zM3 6l7 4 7-4M10 10v8"/>',
 '<path d="M4 5h12M7 5V3h6v2M6 5l1 12h6l1-12M9 8v6M11 8v6"/>'
];
export function isoContextActionGroup(action){
 if(danger.test(action))return 5;
 if(action.startsWith('view:')||action==='fit')return 4;
 if(/support/i.test(action))return 3;
 if(action.startsWith('insert:')||['branch','junctionSpec','geometry','hardware'].includes(action))return 2;
 if(action.startsWith('tie:')||['extend','route','length','split','jog','node'].includes(action))return 1;
 return 0;
}
const menuGlyph=i=>`<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${glyphs[i]}</svg>`;
export function isoContextMenuMarkup(commands){
 return groupNames.map((label,i)=>{
  const rows=commands.filter(c=>isoContextActionGroup(c.action)===i);
  if(!rows.length)return '';
  return `<div role="group" aria-label="${label}" class="iso-context-group"><div class="iso-context-group-label" aria-hidden="true">${label}</div>${rows.map(c=>`<button type="button" role="menuitem" class="${c.destructive?'is-danger':''}" data-iso-context-action="${esc(c.action)}" ${c.action.includes(':')?'':`data-iso-canvas-command="${esc(c.action)}"`}>${menuGlyph(i)}<span>${esc(c.label)}</span></button>`).join('')}</div>`;
 }).join('');
}
export function renderIsoContextPopup(host,state,rerender){
 const popup=host.querySelector('[data-iso-context-menu]'),canvas=host.querySelector('#iso3d-canvas-host');if(!popup||!canvas)return false;
 const iso=state.iso3d,hit=iso.gestureContext,anchor=canvas._isoContextAnchor;
 const close=(focus)=>{canvas._isoContextAnchor=null;popup.hidden=true;if(state.iso3d.gestureContext){state.iso3d={...state.iso3d,gestureContext:null};rerender();}if(focus)canvas.focus({preventScroll:true});};
 if(!hit||!anchor){popup.hidden=true;canvas._isoContextAnchor=null;return false;}
 popup._isoContextClose=close;
 const choices=hit.choices;
 const markup=`<header><strong>${esc(choices?'Choose target':heading(hit))}</strong><button type="button" class="iso-ctx-close" data-iso-context-close aria-label="Close context menu">×</button></header>${choices?choices.map((c,i)=>`<button type="button" role="menuitem" data-iso-context-choice="${i}" data-iso-choose-target="${i}">${esc(heading(c))}</button>`).join(''):isoContextMenuMarkup(isoContextPopupCommands(iso,hit))}`;
 const opened=popup.hidden;popup.hidden=false;
 const focusItem=button=>{if(!button)return;button.focus({preventScroll:true});const b=button.getBoundingClientRect(),r=popup.getBoundingClientRect();if(b.bottom>r.bottom)popup.scrollTop+=b.bottom-r.bottom+4;else if(b.top<r.top)popup.scrollTop-=r.top-b.top+4;};
 if(popup._isoContextMarkup!==markup){popup._isoContextMarkup=markup;popup.innerHTML=markup;}
 const bounds=popup.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(anchor.x+6,window.innerWidth-bounds.width-8))+'px';popup.style.top=Math.max(8,Math.min(anchor.y+6,window.innerHeight-bounds.height-8))+'px';
 popup.onclick=e=>{const b=e.target.closest('button');if(!b)return;const active=state.iso3d.gestureContext;if(!active){close(false);return;}
  if(b.hasAttribute('data-iso-context-close'))return close(true);
  if(b.dataset.isoContextChoice!==undefined){const choice=active.choices?.[Number(b.dataset.isoContextChoice)];if(choice){canvas._isoContextAnchor=null;dispatchIsoCanvasCommand(state,choice,primaryIsoAction(state.iso3d,choice),getIsoCanvasViewport(canvas),rerender);}return;}
  if(b.dataset.isoContextAction){const action=b.dataset.isoContextAction;
   if(!isoContextPopupCommands(state.iso3d,active).some(c=>c.action===action))return;
   canvas._isoContextAnchor=null;
   if(action==='tie:node'){
    state.iso3d={...chooseIsoDrawTool(state.iso3d,'PIPE',active.node.id),tieExisting:true,dragPreview:null,infoBanner:'Tie enabled: drag to one existing node. No new endpoint is created.'};
    return rerender();
   }
   if(action.startsWith('insert:')){state.iso3d=selectIsoCanvasTarget(state.iso3d,active);return beginIsoPlacement(state,{kind:'inline',type:action.slice(7),segmentId:active.seg.id,snap:'centre'},rerender);}
   if(action.startsWith('view:')){const s=state.iso3d,preset=ISO_VIEW_PRESETS[action.slice(5)],points=(canvas._isoRenderNodes??s.doc.nodes).map(n=>[n.x,n.y,n.z]);state.iso3d={...s,gestureContext:null,camera:fitCameraToPoints(points,{...s.camera,yawDeg:preset.yawDeg,pitchDeg:preset.pitchDeg},getIsoCanvasViewport(canvas))};return rerender();}
   dispatchIsoCanvasCommand(state,active,action,getIsoCanvasViewport(canvas),rerender);
  }
 };
 popup.onkeydown=e=>{if(e.key==='Tab'){close(true);return;}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;e.preventDefault();const buttons=[...popup.querySelectorAll('[role="menuitem"]')];if(!buttons.length)return;const at=buttons.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:at<0?(e.key==='ArrowDown'?0:buttons.length-1):(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;focusItem(buttons[next]);};
 if(!popup._isoContextLifecycle){const life=new AbortController();popup._isoContextLifecycle=life;
  document.addEventListener('click',event=>{if(!popup.hidden&&!popup.contains(event.target))popup._isoContextClose(false);},{signal:life.signal});
  document.addEventListener('keydown',event=>{if(!popup.hidden&&event.key==='Escape'&&!popup.contains(event.target)){event.preventDefault();event.stopPropagation();close(true);}},{capture:true,signal:life.signal});
  canvas._isoDisposeContext=()=>life.abort();
 }
 if(opened){popup.scrollTop=0;focusItem(popup.querySelector('[role="menuitem"]'));}
 return true;
}
