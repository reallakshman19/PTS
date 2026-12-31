import {traceMode} from '../common/formulaTracePolicy.js';
import { rackLineInputDiagnostics } from '../../../src/engine/rack/lineIdentity.js';
import { buildRackJsonSnapshot, buildRackMarkdownReport, triggerFileDownload } from './exports.js';

export function bindSectionFileActions(host,state,dispatch,exportReadouts,resetViewport) {
  const files=host.querySelector('[data-sd-files]');
  if(files){files.addEventListener('keydown',e=>{if(e.key==='Escape'){files.open=false;files.querySelector('summary')?.focus();}});files.addEventListener('click',e=>{if(e.target.closest('button'))files.open=false;});}
  const sd = state.sectionDesigner;
  const notify=message=>{let output=host.querySelector('[data-sd-file-feedback]');if(!output){output=document.createElement('output');output.dataset.sdFileFeedback='true';output.setAttribute('role','status');host.querySelector('.section-workspace-actions')?.append(output);}if(output)output.textContent=message;};
  host.querySelector('[data-sd-import-diagnostics]')?.addEventListener('click',()=>triggerFileDownload('rack-import-diagnostics.json',JSON.stringify(sd.importReview,null,2),'application/json'));
  host.querySelector('[data-sd-open-import]')?.addEventListener('click', () => host.querySelector('[data-sd-import]').click());
  host.querySelector('[data-sd-action="export-json"]')?.addEventListener('click', () => {
    const { viewState, layoutResult, preview } = exportReadouts();
    triggerFileDownload('pipe-rack-section.json', JSON.stringify(buildRackJsonSnapshot(viewState, layoutResult, preview?.stationHardware, preview?.cantileverSupports), null, 2), 'application/json');
  });
  host.querySelector('[data-sd-action="export-md"]')?.addEventListener('click', () => {
    const { viewState, layoutResult, preview } = exportReadouts();
    triggerFileDownload('pipe-rack-report.md', buildRackMarkdownReport(viewState, layoutResult, preview?.stationHardware, preview?.cantileverSupports,traceMode()), 'text/markdown');
  });
  host.querySelector('[data-sd-action="export-svg"]')?.addEventListener('click', () => {
    const root=document.getElementById('module-stage')?.querySelector('.sd-workbench');
    const active=root?.querySelector('[data-sd-center-tab][aria-selected="true"]')?.dataset.sdCenterTab;
    const ids={section:'sd-section-svg',loopPlan:'sd-loop-plan-svg',structural3d:'sd-structural-svg'};
    const el=ids[active]&&root.querySelector('#sd-canvas-stage #'+ids[active]);
    if(!el||!el.isConnected){notify('No current SVG drawing available for this view.');return;}
    const copy=el.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');copy.querySelector('#sd-drag-overlay')?.replaceChildren();
    if(triggerFileDownload(el.id+'.svg',new XMLSerializer().serializeToString(copy),'image/svg+xml'))notify('Exported '+(active==='loopPlan'?'plan':active==='section'?'section':'structural')+' drawing.');
  });
  host.querySelector('[data-sd-import]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const snapshot=JSON.parse(await file.text());
      if(host.isConnected&&state.activeModule==='Section Designer'){if(!rackLineInputDiagnostics(snapshot?.lines).length)resetViewport();dispatch({ type: 'IMPORT_SNAPSHOT', snapshot });}
    } catch {
      if(host.isConnected&&state.activeModule==='Section Designer')dispatch({type:'IMPORT_REJECTED',diagnostics:[{severity:'ERROR',code:'RACK_IMPORT_JSON_INVALID',message:'Failed to parse JSON file.'}]});
    }
  });
}
