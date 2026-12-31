import {bindIsoPaletteSources} from './isoPaletteDrag.js';
import { allowIsoExitEdit, downloadIsoProject, hasUnsavedIsoWork } from './isoWorkProtection.js';
import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { undoIsoDoc, redoIsoDoc, createEmptyIsoDoc } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { downloadIsoCaseProject, downloadIsoExchange } from './isoExchangeDownload.js';
import { toggleIsoPdfExport } from './isoPdfExport.js';
import { openIsoPdfSettings } from './isoPdfSettingsDialog.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { importIsoUxmlFile, importRackLineIntoIso, loadWt01MockUxml, renderRackImportControl } from './isoMockLoader.js';
import { downloadText } from './isoDownloadText.js';
import {serializeIsoCanvasSvg} from './isoSvgDownload.js';
import { chooseIsoDrawTool } from './isoBottomActions.js';
import { buildSampleZLoopDoc } from './state.js';
import { ISO_COMPONENT_TYPES } from './isoPresentation.js';
import { clearIsoCanvasAction, deleteIsoAction } from './isoCanvasGestureActions.js';

export function toggleIsoEditing(iso) {
  if (!allowIsoExitEdit(iso)) return iso;
  const next = { ...clearIsoCanvasAction(iso), processDraft:null, tableEditDraft:null, caseProfileDraft:null, sourceRestDraft:null, bulkFixDraft:null, editMode:!iso.editMode, toolMode:'PICK', tieExisting:false, errorBanner:null, infoBanner:null };
  return next.editMode && !next.doc.segments.length ? chooseIsoDrawTool(next,'PIPE') : next;
}

export function renderIso3dStripHtml(iso, sectionDesigner = null) {
  const editOn = iso.editMode === true, hasSketch = iso.doc.segments.length > 0;
  const history = iso.doc.history;
  const command = (key, label, enabled = true, short = label, popup = false) => `<button type="button" class="seg-btn" data-iso-action="${key}" aria-label="${label}" title="${label}"${popup?' aria-haspopup="dialog"':''} ${enabled?'':'disabled'}>${short}</button>`;
  const toolLabel = (label,short) => `<span class="iso-tool-label-wide">${label}</span><span class="iso-tool-label-short">${short}</span>`;
  const editLabel = editOn?'Exit edit':hasSketch?'Edit sketch':'Start drawing';
  const toggle = `<button type="button" class="seg-btn iso-edit-mode-btn ${editOn ? 'is-edit-on' : 'is-edit-off'}"
    data-iso-toggle-edit-mode aria-label="${editLabel}" aria-pressed="${editOn}" title="${editOn?'Switch to read-only view':'Enable editing'}">${toolLabel(editLabel,editOn?'Done':hasSketch?'Edit':'Start')}</button>`;
  const group = (kind,label,content) => `<div class="iso-tool-group" data-iso-tool-group="${kind}" role="group" aria-label="${label}">
      <span class="iso-tool-group-label" aria-hidden="true">${label}</span>${content}</div>`;
  const modes = [['PICK','Select'],['DRAW','Extend route'],['SUPPORT','Support']].map(([key,label])=>
    `<button type="button" class="seg-btn" data-iso-mode="${key}" aria-label="${label}" aria-pressed="${editOn && iso.toolMode===key}" ${editOn?'':'disabled'}>${key==='DRAW'?toolLabel(label,'Extend'):label}</button>`).join('');
  const fittings = ISO_COMPONENT_TYPES.filter(([key])=>key!=='PIPE').map(([key,label])=>
    `<button type="button" class="seg-btn" data-iso-comp="${key}" aria-pressed="${editOn && iso.toolMode==='FITTING' && iso.drawType===key}" ${editOn?'':'disabled'}>${label}</button>`).join('');
  const unsaved=hasUnsavedIsoWork(iso);
  const pdfRunning=iso.pdfExport?.status==='RUNNING';
  const edits = command('undo','Undo',editOn && Boolean(history?.past?.length))
    + command('redo','Redo',editOn && Boolean(history?.future?.length))
    + command('delete','Delete selection',editOn && Boolean(iso.doc.selectedNodeId || iso.doc.selectedSegmentId),'Delete')
    + command('clear','Clear sketch',editOn && (hasSketch||unsaved),'Clear');
  const moreFiles = command('sample','Sample Loop',true,'Sample loop')
    + command('wt01','WT01 UXML',true,'WT01 example') + renderRackImportControl(sectionDesigner)
    + command('export-project-uxml','Export native project UXML',hasSketch,'Native project UXML')
    + command('export-pdf',pdfRunning?'Cancel PDF export':'Export Isometric PDF',hasSketch,
      pdfRunning?'Cancel PDF':'Isometric PDF…',!pdfRunning);
  const files = command('import-uxml','Open project or import UXML',true,'Open')
    + command('save-project','Save project',hasSketch||unsaved,
      toolLabel(unsaved?'Save project •':'Save project',unsaved?'Save •':'Save'))
    + command('export-uxml','Export UXML',hasSketch,'UXML')
    + command('export-svg','Export complete ISO SVG',hasSketch,'SVG')
    + `<details class="iso-file-menu" data-iso-file-menu><summary class="seg-btn" title="Examples, rack import and additional exports">File ▾</summary><div class="iso-file-menu-popup" popover="auto" aria-label="Additional file actions">${moreFiles}</div></details>`;
  return `<section class="strip iso-strip" data-iso-strip>
    <div class="iso-strip-row" role="toolbar" aria-label="3D Iso Draw toolbar">
      ${group('mode','Mode',toggle+'<button type="button" class="seg-btn" data-engineering-table>Engineering Table</button>'+modes)}
      ${group('fittings','Fittings',fittings)}
      ${group('edit','Edit',edits)}
      ${group('sketch','Sketch',files)}
      <input type="file" accept=".json,.uxml,.xml,application/json,text/xml,application/xml" data-iso-uxml-file hidden>
    </div>
  </section>`;
}

export function bindIsoUndo(button, state, onMutate) {
  if (!button) return;
  const undo = () => {
    const iso = state.iso3d;
    if (iso.editMode && iso.doc.history?.past?.length) onMutate(undoIsoDoc(iso.doc), 'Undone last edit');
  };
  button.addEventListener('click', undo);
  // Chromium can suppress the compatibility click immediately after a canvas drag.
  let start = null, startDoc = null;
  button.addEventListener('touchstart', event => {
    start = !button.disabled && event.touches.length === 1 ? event.touches[0] : null;
    startDoc = state.iso3d.doc;
  }, {passive:true});
  button.addEventListener('touchcancel', () => { start = null; });
  button.addEventListener('touchend', event => {
    const first = start;
    start = null;
    const end = event.changedTouches[0];
    if (!first || !end || first.identifier !== end.identifier || startDoc !== state.iso3d.doc) return;
    if (Math.hypot(end.clientX - first.clientX, end.clientY - first.clientY) > 7) return;
    if (!button.contains(button.ownerDocument.elementFromPoint(end.clientX, end.clientY))) return;
    event.preventDefault();
    undo();
  }, {passive:false});
}

function bindFileMenu(host) {
  const menu=host.querySelector('[data-iso-file-menu]');
  if(!menu)return;
  const summary=menu.querySelector('summary'),popup=menu.querySelector('[popover]');
  const close=()=>{menu.open=false;if(popup.matches(':popover-open'))popup.hidePopover();};
  menu.addEventListener('toggle',()=>{
    if(!menu.open)return close();
    const box=summary.getBoundingClientRect();
    popup.style.left=Math.max(8,Math.min(box.left,innerWidth-248))+'px';
    popup.style.top=box.bottom+5+'px';
    if(!popup.matches(':popover-open'))popup.showPopover();
    popup.style.top=Math.max(8,Math.min(box.bottom+5,innerHeight-popup.offsetHeight-8))+'px';
  });
  popup.addEventListener('toggle',e=>{if(e.newState==='closed'&&menu.isConnected)menu.open=false;});
  popup.addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))close();});
  popup.addEventListener('change',e=>{if(e.target.matches('[data-iso-rack-import]'))close();});
}

export function bindIso3dStrip(host, state, onMutateDoc, rerender, onLoadDoc = onMutateDoc) {
  bindFileMenu(host);
  bindIsoPaletteSources(host,state);
  bindIsoUndo(host.querySelector('[data-iso-action="undo"]'), state, onMutateDoc);
  host.querySelector('[data-iso-toggle-edit-mode]')?.addEventListener('click', () => {
    state.iso3d = toggleIsoEditing(state.iso3d);
    rerender();
  });
  host.querySelectorAll('[data-iso-comp]').forEach((btn) => btn.addEventListener('click', () => {
    state.iso3d = chooseIsoDrawTool(state.iso3d,btn.dataset.isoComp);
    rerender();
  }));
  host.querySelectorAll('[data-iso-mode]').forEach(button => button.addEventListener('click', () => {
    const iso = state.iso3d, mode = button.dataset.isoMode;
    if (!iso.editMode || mode === iso.toolMode && (mode !== 'DRAW' || iso.drawToolArmed)) return;
    state.iso3d = mode === 'DRAW' ? chooseIsoDrawTool(iso,'PIPE') : { ...clearIsoCanvasAction(iso), toolMode:mode, tieExisting:false, errorBanner:null, infoBanner:null };
    rerender();
  }));
  host.querySelectorAll('[data-iso-action]:not([data-iso-action="undo"])').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.isoAction, iso = state.iso3d;
    if (act === 'redo' || act === 'delete' || act === 'clear') {
      const g = assertIsoEditMode(iso, act);
      if (!g.ok) { state.iso3d = { ...iso, errorBanner: g.error }; return rerender(); }
    }
    if (act === 'redo') return onMutateDoc(redoIsoDoc(iso.doc), 'Redone edit');
    if (act === 'delete') { state.iso3d = deleteIsoAction(iso); return rerender(); }
    if (act === 'sample') {
      const sample = buildSampleZLoopDoc();
      const camera = fitCameraToPoints(sample.doc.nodes.map((n) => [n.x, n.y, n.z]), sample.camera, getIsoCanvasViewport(document.getElementById('iso3d-canvas-host')));
      return onLoadDoc(sample.doc, 'Loaded Sample 3D Z-Loop (8" Sch 40, 350°F, 1.5 MPa)', 'Load Sample Loop', {camera});
    }
    if (act === 'wt01') return void loadWt01MockUxml(state, onLoadDoc, rerender);
    if (act === 'clear') return onLoadDoc(createEmptyIsoDoc(),'Cleared 3D isometric sketch','Clear sketch',
      {solverMode:'AUTO',inputMode:'AXIS',stepperMode:'seg'});
    if (act === 'save-project') return downloadIsoProject(state,downloadText,rerender);
    if (act === 'export-uxml') return downloadIsoExchange(state,downloadText,rerender);
    if (act === 'export-project-uxml') return downloadIsoCaseProject(state,downloadText);
    if (act === 'export-svg') return downloadText('pipetools-3d-iso.svg',serializeIsoCanvasSvg(document.getElementById('iso3d-svg')),'image/svg+xml');
    if (act === 'export-pdf') {
      if (iso.pdfExport?.status==='RUNNING') return toggleIsoPdfExport(state,rerender);
      return openIsoPdfSettings(btn,state,settings=>toggleIsoPdfExport(state,rerender,{settings}));
    }
    if (act === 'import-uxml') return host.querySelector('[data-iso-uxml-file]')?.click();
  }));
  host.querySelector('[data-iso-rack-import]')?.addEventListener('change', (e) => {
    const lineId = e.target.value;
    e.target.value = '';
    importRackLineIntoIso(lineId, state, onLoadDoc, rerender);
  });
  host.querySelector('[data-iso-uxml-file]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    try { await importIsoUxmlFile(file, state, onLoadDoc, rerender); } finally { e.target.value = ''; }
  });
}
