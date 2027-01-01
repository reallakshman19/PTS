import {isoSourceGraphic} from './isoSourceGraphic.js';
import { isoSupportPresentation } from '../../../src/iso3d/isoSupportPresentation.js';
import { selectIsoCanvasTarget } from './isoCanvasGestureActions.js';
import { openIsoDrawer } from './isoPresentation.js';
import { dispatchIsoCanvasCommand } from './isoPlacementControls.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups=[['spans','Pipe spans'],['fittings','Valves & fittings'],['supports','Supports'],['nodes','Nodes & terminals'],['checks','Continuity audit']];
const PAGE=40;
const fmt=v=>Number.isFinite(v)?String(Math.round(v*1000)/1000):'unset';
export function isoExplorerRecords(doc,up='Z') {
 const rows={spans:[],fittings:[],supports:[],nodes:[]};const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
 for(const s of doc.segments){
  const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId),len=a&&b?Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z):null;
  const kind=s.type==='PIPE'?'spans':'fittings';
  const graphic=isoSourceGraphic(doc,s),subtype=s.meta?.subtype??s.meta?.component?.subtype??graphic?.subtype,schedule=s.meta?.schedule??s.schedule;
  const title=`${s.id} · ${s.meta?.designation??s.type}${kind==='fittings'&&subtype?` · ${subtype}`:''}`;
  const end=graphic?.flangeFace?` · Face ${graphic.flangeFace}`:graphic?.endType?` · ${graphic.endType}`:'';
  const arc=s.meta?.arc,r=s.meta?.bendRadiusMm,sweep=arc?.sweepRad;
  const centerline=arc&&Number.isFinite(r)&&r>0&&Number.isFinite(sweep)&&sweep!==0?r*Math.abs(sweep):null;
  const lengthDetail=arc?`${Number.isFinite(centerline)?`${fmt(centerline)} mm centerline`:'Centerline unset'} · ${fmt(len)} mm chord`:`${fmt(len)} mm${s.type!=='PIPE'?' chord':''}`;
  const detail=`${fmt(s.diameter)} × ${fmt(s.thickness)} mm${schedule?` · Sch ${schedule}`:''} · ${lengthDetail}${end}`;
  rows[kind].push({id:s.id,kind:'segment',title,detail,search:`${title} ${detail} ${s.meta?.nps??''} ${s.material??''} ${s.meta?.lineNo??''} ${s.meta?.catalogRowId??''} ${s.meta?.sourceComponentId??''}`.toLowerCase()});
 }
 for(const n of doc.nodes){
  const kind=n.meta?.fittingKind?String(n.meta.fittingKind):'Node';
  const title=`${n.id} · ${kind}`,detail=`(${fmt(n.x)}, ${fmt(n.y)}, ${fmt(n.z)}) mm`;
  rows.nodes.push({id:n.id,kind:'node',title,detail,search:`${title} ${detail}`.toLowerCase()});
  const sup=isoSupportPresentation(n,up);
  if(sup.kind!=='FREE')rows.supports.push({id:n.id,kind:'support',title:`${n.id} · ${sup.name}`,detail:sup.label,search:`${n.id} ${sup.label}`.toLowerCase()});
  if(n.meta?.fittingKind)rows.fittings.push({id:n.id,kind:'node',title,detail,search:`${title} ${detail}`.toLowerCase()});
 }
 return rows;
}
export function isoExplorerPage(rows,query,limit,selected){
 const q=query.trim().toLowerCase(),filtered=q?rows.filter(row=>row.search.includes(q)):rows;
 const page=filtered.slice(0,limit),match=selected&&filtered.find(row=>row.id===selected);
 if(match&&!page.includes(match))page.push(match);
 return {rows:page,total:filtered.length};
}
export function isoExplorerShellHtml(){return `<aside id="iso-left-explorer" class="iso-left-explorer" data-iso-left-explorer aria-label="Property Explorer" hidden>
 <header class="iso-explorer-head"><strong>Property Explorer</strong><small data-iso-explorer-count></small><button type="button" class="iso-mini-btn" data-iso-explorer-close aria-label="Close property explorer">×</button></header>
 <div class="iso-explorer-class" data-iso-explorer-class></div>
 <input type="search" data-iso-explorer-search aria-label="Filter piping explorer" placeholder="Filter tag, NPS, fitting…" autocomplete="off">
 <div class="iso-explorer-filters" role="group" aria-label="Explorer category">${[['all','All'],['spans','Spans'],['fittings','Fittings'],['supports','Supports'],['nodes','Nodes'],['checks','Checks']].map(([id,label])=>`<button type="button" class="iso-mini-btn" data-iso-explorer-filter="${id}" aria-pressed="${id==='all'}">${label}</button>`).join('')}</div>
 <div class="iso-explorer-scroll" data-iso-explorer-rows></div></aside>`;}
function desktopDock(){return window.matchMedia('(min-width:1280px) and (pointer:fine)').matches;}
export function renderIsoLeftExplorer(host,state,topo,rerender){
 const panel=host.querySelector('[data-iso-left-explorer]'),work=host.querySelector('[data-iso3d-workbench]');if(!panel||!work)return;
 const ui=panel._isoExplorer??={open:desktopDock(),userChoice:null,query:'',filter:'all',limits:{},closed:new Set(['checks'])};
 const toggle=host.querySelector('[data-iso-explorer-toggle]');const canvas=host.querySelector('#iso3d-canvas-host');
 const show=()=>{panel.hidden=!ui.open||work.dataset.isoTable!=='closed';work.dataset.isoExplorerOpen=String(!panel.hidden);if(toggle){toggle.setAttribute('aria-expanded',String(!panel.hidden));toggle.disabled=work.dataset.isoTable!=='closed';}};
 const togglePanel=(open)=>{ui.open=open;ui.userChoice=open;show();if(open)render();else toggle?.focus({preventScroll:true});};
 const currentRows=()=>{
  const iso=state.iso3d,doc=iso.doc,cache=panel._isoExplorerRows;
  if(!cache||cache.nodes!==doc.nodes||cache.segments!==doc.segments||cache.up!==iso.drawingUpAxis)panel._isoExplorerRows={nodes:doc.nodes,segments:doc.segments,up:iso.drawingUpAxis,rows:isoExplorerRecords(doc,iso.drawingUpAxis)};
  const issues=topo.issues??[];
  return {...panel._isoExplorerRows.rows,checks:issues.map((issue,i)=>({id:String(i),kind:'check',title:issue.code,detail:issue.message,search:`${issue.code} ${issue.message}`.toLowerCase(),severity:issue.severity}))};
 };
 const render=()=>{
  if(panel.hidden)return;
  const iso=state.iso3d,doc=iso.doc,rows=currentRows(),selection=doc.selectedNodeId??doc.selectedSegmentId;
  panel.querySelector('[data-iso-explorer-count]').textContent=`${doc.nodes.length}N · ${doc.segments.length}S`;
  const d=doc.activeDefaults??{};panel.querySelector('[data-iso-explorer-class]').textContent=`Line defaults · ${d.diameter==null?'OD unset':fmt(d.diameter)+' mm'} · ${d.schedule==null||String(d.schedule).trim()===''?'Sch unset':'Sch '+d.schedule}`;
  panel.querySelectorAll('[data-iso-explorer-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.isoExplorerFilter===ui.filter)));
  const list=panel.querySelector('[data-iso-explorer-rows]');
  const markup=groups.filter(([k])=>ui.filter==='all'||ui.filter===k).map(([k,label])=>{
   const page=isoExplorerPage(rows[k],ui.query,ui.limits[k]??PAGE,k==='checks'?null:selection);
   const found=page.rows.map(r=>`<button type="button" class="iso-explorer-row${r.id===selection&&k!=='checks'?' is-selected':''}" data-iso-explorer-kind="${r.kind}" data-iso-explorer-id="${esc(r.id)}" ${r.id===selection&&k!=='checks'?'aria-current="true"':''}><span>${esc(r.title)}</span><small>${esc(r.detail)}</small></button>`).join('');
   return `<details data-iso-explorer-group="${k}" ${!ui.closed.has(k)||ui.query?'open':''}><summary>${label} (${page.total})</summary>${found||'<small class="iso-explorer-empty">No matching records.</small>'}${page.total>page.rows.length?`<button type="button" class="iso-mini-btn" data-iso-explorer-more="${k}">Show more (${page.total-page.rows.length})</button>`:''}</details>`;
  }).join('');
  if(list._isoExplorerMarkup!==markup){list._isoExplorerMarkup=markup;list.innerHTML=markup;list.querySelectorAll('details').forEach(d=>d.ontoggle=()=>{if(d.isConnected){if(d.open)ui.closed.delete(d.dataset.isoExplorerGroup);else ui.closed.add(d.dataset.isoExplorerGroup);}});}
 };
 const resolveHit=button=>{const iso=state.iso3d,doc=iso.doc,id=button.dataset.isoExplorerId,kind=button.dataset.isoExplorerKind;
  if(kind==='segment'){const seg=doc.segments.find(x=>x.id===id);return seg?{kind:'segment',seg,t:.5}:null;}
  const node=doc.nodes.find(x=>x.id===id);return node?{kind:kind==='support'?'support':node.meta?.fittingKind?'junction':'node',node}:null;
 };
 const select=button=>{const kind=button.dataset.isoExplorerKind;let next=state.iso3d;
  if(kind==='check'){const issue=topo.issues?.[Number(button.dataset.isoExplorerId)];if(!issue)return;const node=next.doc.nodes.find(n=>n.id===issue.nodeId);if(node)next=selectIsoCanvasTarget(next,{kind:'node',node});next=openIsoDrawer(next,'edit');}
  else{const hit=resolveHit(button);if(!hit)return;next=openIsoDrawer(selectIsoCanvasTarget(next,hit),hit.kind==='support'?'support':'spec');}
  if(!desktopDock()){ui.open=false;ui.userChoice=false;}
  state.iso3d=next;rerender();
 };
 panel.onclick=event=>{const b=event.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-iso-explorer-close'))return togglePanel(false);
  if(b.dataset.isoExplorerFilter){ui.filter=b.dataset.isoExplorerFilter;render();return;}
  if(b.dataset.isoExplorerMore){const k=b.dataset.isoExplorerMore;ui.limits[k]=(ui.limits[k]??PAGE)+PAGE;render();return;}
  if(b.dataset.isoExplorerKind)select(b);
 };
 panel.oncontextmenu=event=>{const b=event.target.closest('[data-iso-explorer-kind]');if(!b||b.dataset.isoExplorerKind==='check')return;event.preventDefault();const hit=resolveHit(b);if(hit){canvas._isoContextAnchor={x:event.clientX,y:event.clientY};dispatchIsoCanvasCommand(state,hit,'context',getIsoCanvasViewport(canvas),rerender);}};
 panel.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();togglePanel(false);}};
 const search=panel.querySelector('[data-iso-explorer-search]');search.oninput=()=>{ui.query=search.value;ui.limits={};render();};
 if(toggle)toggle.onclick=()=>togglePanel(panel.hidden);
 if(!panel._isoExplorerMedia){const mq=window.matchMedia('(min-width:1280px) and (pointer:fine)');const fit=()=>{if(ui.userChoice===null)ui.open=mq.matches;rerender();};mq.addEventListener('change',fit);panel._isoExplorerMedia=true;canvas._isoDisposeExplorer=()=>mq.removeEventListener('change',fit);}
 show();render();
}
