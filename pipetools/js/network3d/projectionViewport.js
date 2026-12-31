// Local presentation only: no model/solver writes, no perspective orbit claim.
const cameras=new WeakMap();
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function projectionViewBox(fit,{zoom=1,x=0,y=0}={}){
 const [left,top,w,h]=fit,z=clamp(zoom,.5,8);
 return [left+w/2+w*x-w/(2*z),top+h/2+h*y-h/(2*z),w/z,h/z];
}
export function projectionToolbar(){
 return '<div class="network-projection-tools" role="group" aria-label="Projection navigation"><span>2D projections of 3D route</span><button type="button" data-projection-action="fit">Fit</button><button type="button" data-projection-action="in" aria-label="Zoom in">+</button><button type="button" data-projection-action="out" aria-label="Zoom out">−</button><button type="button" data-projection-action="left" aria-label="Pan left">←</button><button type="button" data-projection-action="right" aria-label="Pan right">→</button><button type="button" data-projection-action="up" aria-label="Pan up">↑</button><button type="button" data-projection-action="down" aria-label="Pan down">↓</button><button type="button" data-projection-action="expand" aria-pressed="false">Expand viewport</button><output data-projection-zoom aria-live="polite">100%</output><small>Drag empty drawing space to pan; node drag edits geometry only in editable orthogonal views.</small></div>';
}
export function bindProjectionViewport(host,svg,n3,geometry,actions){
 const panel=svg.closest('[data-network-projection]');if(!panel)return;
 const fit=svg.getAttribute('viewBox').split(/\s+/).map(Number);if(fit.length!==4||!fit.every(Number.isFinite)||fit[2]<=0||fit[3]<=0)return;
 const key=JSON.stringify([n3.sourceMode,n3.routeView??'ISO',geometry.nodes?.map(n=>n.id),geometry.segments?.map(s=>s.id)]);
 let camera=cameras.get(host);if(camera?.key!==key){const sameSource=camera?.source===n3.sourceMode;camera={key,source:n3.sourceMode,zoom:1,x:0,y:0,expanded:Boolean(sameSource&&camera?.expanded),overlayExpanded:Boolean(sameSource&&camera?.overlayExpanded)};cameras.set(host,camera);}
 const expand=panel.querySelector('[data-projection-action="expand"]'),more=panel.querySelector('[data-projection-overlay-more]');
 const overlay=()=>{panel.dataset.overlayExpanded=String(Boolean(camera.overlayExpanded));more?.setAttribute('aria-expanded',panel.dataset.overlayExpanded);};
 more?.addEventListener('click',()=>{camera.overlayExpanded=!camera.overlayExpanded;overlay();});overlay();
 const draw=()=>{svg.setAttribute('viewBox',projectionViewBox(fit,camera).join(' '));panel.dataset.routeExpanded=String(camera.expanded);expand.textContent=camera.expanded?'Restore viewport':'Expand viewport';expand.setAttribute('aria-pressed',String(camera.expanded));panel.querySelector('[data-projection-zoom]').textContent=Math.round(camera.zoom*100)+'%';};
 const change=action=>{if(action==='fit')Object.assign(camera,{zoom:1,x:0,y:0});else if(action==='in'||action==='out')camera.zoom=clamp(camera.zoom*(action==='in'?1.25:.8),.5,8);else if(action==='expand')camera.expanded=!camera.expanded;else {const step=.15/camera.zoom;if(action==='left')camera.x-=step;if(action==='right')camera.x+=step;if(action==='up')camera.y-=step;if(action==='down')camera.y+=step;}draw();};
 panel.querySelectorAll('[data-projection-action]').forEach(b=>b.addEventListener('click',()=>change(b.dataset.projectionAction)));
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'&&camera.expanded){camera.expanded=false;draw();expand.focus();}});
 let drag=null;
 svg.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('[data-route-member-hit],[data-route-node-hit]'))return;const m=svg.getScreenCTM()?.inverse();if(!m)return;drag={id:e.pointerId,start:new DOMPoint(e.clientX,e.clientY).matrixTransform(m),m,x:camera.x,y:camera.y};svg.setPointerCapture(e.pointerId);svg.dataset.routeDragging='true';e.preventDefault();});
 svg.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.m);camera.x=drag.x-(p.x-drag.start.x)/fit[2];camera.y=drag.y-(p.y-drag.start.y)/fit[3];draw();});
 const end=e=>{if(drag?.id!==e.pointerId)return;drag=null;delete svg.dataset.routeDragging;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);actions.rerender?.();};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(name,end);
 draw();
}
