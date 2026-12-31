import { normalizeIsoGestureSettings } from './isoGestureSettings.js';
import { screenDeltaToWorldAxis } from '../../../src/iso3d/isoCamera.js';
import { canDragDrawNode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoDesktopActions } from './isoDesktopActions.js';
import { hitAtCanvasEvent, viewDims, clientToViewCoords } from './isoCanvasHit.js';
import { isoCanvasSelection, isoCtrlDragNode } from './isoCanvasGestureActions.js';

import { previewIsoExplicitTie } from './isoExplicitTie.js';
import { resolveIsoPlaneDrag } from './isoPlaneDrag.js';

const DOUBLE_TAP_PX = 18;
const hitKey = hit => `${hit.kind}:${hit.seg?.id ?? hit.node?.id ?? ''}:${hit.role ?? ''}`;

export function bindIsoPointerController(host, getCtx, handlers) {
  if (!host || host.dataset.isoPointerBound === 'true') return;
  host.dataset.isoPointerBound = 'true';
  const lifecycle = new AbortController();
  const pointers = new Map();
  let pointer = null, pending = null, multi = null, waitForAllUp = false;
  let heldPosition = null;
  const clearHold = () => clearTimeout(pointer?.hold);
  const clearTap = () => { clearTimeout(pending?.timer); pending = null; };
  const cancel = () => {
    clearHold(); clearTap(); pointer = null; multi = null;
    pointers.clear(); waitForAllUp = false;
    handlers.onDragPreview(null);
  };
  host._isoCancelPointer = cancel;
  host._isoCancelPendingTap = clearTap;
  // A dock resize can happen between taps. Clear a running drag while leaving the pending tap intact.
  host._isoCancelActivePointer = () => { if (pointers.size) cancel(); };
  host._isoDisposePointer = () => { cancel(); lifecycle.abort(); };
  window.addEventListener('blur', cancel, { signal:lifecycle.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); }, { signal:lifecycle.signal });
  const captureEvents = { capture:true, signal:lifecycle.signal };
  document.addEventListener('pointerdown', () => { heldPosition = null; }, captureEvents);
  document.addEventListener('click', event => {
    if (!heldPosition || event.detail===0) return;
    const { x, y } = heldPosition;
    heldPosition = null;
    if (Math.hypot(event.clientX-x,event.clientY-y)>DOUBLE_TAP_PX) return;
    // Releasing a hold can synthesize a click on a HUD button that moved under the finger.
    event.preventDefault();
    event.stopImmediatePropagation();
  }, captureEvents);

  const pinchPose = () => {
    const [a,b] = pointers.values();
    return { x:(a.x+b.x)/2, y:(a.y+b.y)/2, d:Math.hypot(a.x-b.x,a.y-b.y) };
  };

  host.addEventListener('pointerdown', event => {
    const pipeButton=event.target?.closest?.('[data-iso-bubble="pipe"]');
    if (!pipeButton && event.target?.closest?.('.iso-canvas-hud, [data-iso-view-note]') || event.button > 2) return;
    const h = hitAtCanvasEvent(host, getCtx, event);
    if (!h) return;
    const { hit, ctx:{ iso } } = h;
    const nav = event.pointerType === 'mouse' && event.button !== 0;
    if (nav) event.preventDefault();
    if (event.button === 2) host._isoRightDrag = false;
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    try { host.setPointerCapture(event.pointerId); } catch {}
    if (pointers.size > 1) {
      clearHold(); clearTap(); pointer = null;
      handlers.onDragPreview(null);
      waitForAllUp = true;
      multi = { ...pinchPose(), camera:{ ...iso.camera } };
      return;
    }
    if (waitForAllUp) return;
    if (nav) clearTap();
    const settings = normalizeIsoGestureSettings(iso.gestureSettings);
    const pointPick=handlers.isPointPickActive?.();
    const routeNode = pointPick ? null : isoCtrlDragNode(iso,hit,event);
    if (routeNode) { event.preventDefault(); clearTap(); }
    const drawing = iso.editMode && iso.toolMode === 'DRAW' && !['result','nodeResult','support'].includes(hit.kind);
    const mode = event.button === 1 ? 'pan'
      : pointPick ? 'orbit' : routeNode || !nav && (canDragDrawNode(iso,hit) || drawing && hit.node) ? 'extend'
        : !nav && iso.editMode && iso.toolMode !== 'SUPPORT' && hit.kind === 'node' ? 'move' : 'orbit';
    const capture = pointer = {
      id:event.pointerId, type:event.pointerType, button:event.button, nav, settings, mode, hit, routeNode,
      x:event.clientX, y:event.clientY, camera:{ ...iso.camera }, nodes:iso.doc.nodes, segments:iso.doc.segments,
      editMode:iso.editMode, toolMode:iso.toolMode,
      moved:false, held:false, preview:null, hold:null,
    };
    if (!pointPick && !pipeButton && !nav && event.pointerType !== 'mouse') capture.hold = setTimeout(() => {
      if (pointer !== capture || capture.moved) return;
      clearTap();
      capture.held = true;
      heldPosition = { x:capture.x, y:capture.y };
      handlers.onContext(hit,{x:capture.x,y:capture.y});
    }, settings.holdMs);
    if (!nav) host.focus({ preventScroll:true });
  });

  host.addEventListener('pointermove', event => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (multi && pointers.size >= 2) {
      const p = pinchPose(), camera = multi.camera, rect = host.getBoundingClientRect();
      if (multi.d > 0 && p.d > 0) {
        const zoom = Math.max(.01, Math.min(2.5, camera.zoom * p.d / multi.d)), ratio = zoom / camera.zoom;
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        handlers.onOrbitCamera({ zoom, panX:p.x-cx-(multi.x-cx-(camera.panX||0))*ratio, panY:p.y-cy-(multi.y-cy-(camera.panY||0))*ratio });
      }
      return;
    }
    if (!pointer || pointer.id !== event.pointerId || pointer.held) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    if (!pointer.moved && Math.hypot(dx, dy) >= pointer.settings.moveSlopPx) {
      clearHold(); clearTap(); pointer.moved = true;
      if (pointer.button === 2) host._isoRightDrag = true;
    }
    if (!pointer.moved) return;
    if (pointer.mode === 'move' || pointer.mode === 'extend') {
      const { iso, proj } = getCtx();
      const svg = host.querySelector('#iso3d-svg'), rect = svg?.getBoundingClientRect();
      const [vw,vh] = viewDims(svg, proj);
      const scale = rect?.width && rect?.height ? 1 / Math.min(rect.width/vw, rect.height/vh) : 1;
      const options = {
        lockedAxis:iso.lockedAxis, stepMm:pointer.settings.stepMm, minScreenPx:pointer.settings.moveSlopPx*scale,
      };
      let snap = screenDeltaToWorldAxis(dx*scale,dy*scale,pointer.camera,options);
      if (!snap && pointer.mode==='move' && /^[+-][XYZ]$/.test(iso.lockedAxis)) {
        options.lockedAxis = `${iso.lockedAxis[0]==='+'?'-':'+'}${iso.lockedAxis[1]}`;
        snap = screenDeltaToWorldAxis(dx*scale,dy*scale,pointer.camera,options);
      }
      const node = pointer.routeNode ?? pointer.hit.node;
      const from = [node.x,node.y,node.z];
      if(pointer.mode==='extend'&&iso.tieExisting&&iso.toolMode==='DRAW'&&iso.drawType==='PIPE'){
        const result=iso.overlay.nts?{ok:false,error:'Turn off NTS before tying endpoints.'}:previewIsoExplicitTie(iso.doc,proj,node,clientToViewCoords(svg,proj,event.clientX,event.clientY),iso.lockedAxis,pointer.type==='touch',iso.draftPlane??'3D',iso.draftElevationMm??0);
        pointer.preview=handlers.onDragPreview({kind:'extend',tie:true,fromNodeId:node.id,from,to:from,axis:snap?.axis??iso.lockedAxis,lengthMm:0,...result});
        return;
      }
      if(pointer.mode==='extend'&&iso.draftPlane&&iso.draftPlane!=='3D'){
        const planned=resolveIsoPlaneDrag(dx*scale,dy*scale,pointer.camera,options,{from,plane:iso.draftPlane,elevationMm:iso.draftElevationMm??0});
        if(planned.error){pointer.preview=handlers.onDragPreview({kind:'extend',planeError:true,error:planned.error,fromNodeId:node.id,from,to:from,axis:iso.lockedAxis,lengthMm:0});return;}
        snap=planned.snap;
      }
      const preview = snap && { kind:pointer.mode, continuous:Boolean(pointer.routeNode) || pointer.hit.kind==='extend', fromNodeId:node.id, from, to:from.map((v,i) => v+snap.delta3d[i]), axis:snap.axis, lengthMm:snap.lengthMm };
      pointer.preview = handlers.onDragPreview(preview);
      return;
    }
    const cam = pointer.camera;
    if (pointer.mode === 'pan') handlers.onOrbitCamera({ panX:(cam.panX||0)+dx, panY:(cam.panY||0)+dy });
    else handlers.onOrbitCamera({ yawDeg:cam.yawDeg-dx*.45, pitchDeg:Math.max(-89,Math.min(89,cam.pitchDeg+dy*.45)) });
  });

  host.addEventListener('pointerup', event => {
    pointers.delete(event.pointerId);
    if (waitForAllUp) { if (!pointers.size) { multi = null; waitForAllUp = false; } return; }
    if (!pointer || pointer.id !== event.pointerId) return;
    clearHold();
    const current = pointer;
    pointer = null;
    if (current.held) return;
    if (current.nav) {
      // Chromium may fire contextmenu on right button DOWN. Make the user
      // decision only on release, after the drag threshold is known.
      if(current.button===2&&!current.moved)handlers.onContext(current.hit,{x:event.clientX,y:event.clientY});
      return;
    }
    const { iso,proj } = getCtx();
    if (current.moved) {
      if (current.preview && iso.editMode && iso.doc.nodes === current.nodes && iso.doc.segments === current.segments) {
        if(current.preview.tie&&current.preview.ok){
          const svg=host.querySelector('#iso3d-svg'),node=current.routeNode??current.hit.node;
          const release=previewIsoExplicitTie(iso.doc,proj,node,clientToViewCoords(svg,proj,event.clientX,event.clientY),iso.lockedAxis,current.type==='touch',iso.draftPlane??'3D',iso.draftElevationMm??0);
          if(!release.ok||release.connectToNodeId!==current.preview.connectToNodeId)current.preview={...current.preview,ok:false,error:'Tie target changed before release; try again.'};
        }
        handlers.onCommitDrag(current.preview);
      } else handlers.onDragPreview(null);
      return;
    }
    if (current.routeNode) return;
    if (iso.doc.nodes !== current.nodes || iso.doc.segments !== current.segments || iso.editMode !== current.editMode || iso.toolMode !== current.toolMode) { clearTap(); return; }
    const key = hitKey(current.hit), x = event.clientX, y = event.clientY;
    const second = pending?.key === key && pending.type === current.type && Math.hypot(x-pending.x,y-pending.y) <= DOUBLE_TAP_PX;
    clearTap();
    if (handlers.onPointPick?.(current.hit)) return;
    if (current.hit.kind==='extend' || iso.editMode && iso.toolMode === 'DRAW' && current.hit.node && current.hit.kind!=='support') {
      handlers.onSingle(current.hit);
      return;
    }
    // Selection can expand the HUD and move the canvas before the second touch lands.
    const deferSelect = current.type==='touch' && !second;
    if (!deferSelect) handlers.onSelect(current.hit);
    if (second) { handlers.onDouble(current.hit); return; }
    const timer = setTimeout(() => {
      pending = null;
      const latest = getCtx().iso;
      if (latest.editMode === current.editMode && latest.toolMode === current.toolMode &&
          latest.doc.nodes === current.nodes && latest.doc.segments === current.segments) {
        if (deferSelect) handlers.onSelect(current.hit);
        handlers.onSingle(current.hit);
      }
    }, current.settings.doubleTapMs);
    pending = { key, x, y, type:current.type, timer };
  });

  host.addEventListener('pointercancel', cancel);
  host.addEventListener('lostpointercapture', event => { if (pointers.has(event.pointerId)) cancel(); });
  host.addEventListener('keydown', event => {
    if (event.key === 'Escape') cancel();
    if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();clearTap();const r=host.getBoundingClientRect();handlers.onContext(isoCanvasSelection(getCtx().iso),{x:r.left+r.width/2,y:r.top+r.height/2});}
  });
  host.addEventListener('focusout', event => { if (!host.contains(event.relatedTarget)) cancel(); });
  bindIsoDesktopActions(host, getCtx, { ...handlers, onContext:(hit,point) => { clearTap(); handlers.onContext(hit,point); } });
}
