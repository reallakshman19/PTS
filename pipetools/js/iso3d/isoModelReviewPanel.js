/** Model-only review. Inputs and physical clearance; no engineering solve. */
import {evaluateIsoReadiness} from '../../../src/iso3d/isoSolverReadiness.js';
import {isoMaterialSolverConfig} from './isoMaterialLoader.js';
import {isoSupportLinkEsc as esc,renderIsoSupportIssueList,bindIsoSupportIssueLinks} from './isoSupportFocus.js';
import {renderIsoBulkFixPanel} from './isoBulkFixPanel.js';
import {selectIsoCanvasTarget} from './isoCanvasGestureActions.js';
const running=new WeakMap();
const current=(iso,check)=>check&&check.nodes===iso.doc.nodes&&check.segments===iso.doc.segments&&check.pipeRows===iso.catalog?.pipeRows&&check.rows===iso.catalog?.rows;
export function disposeIsoModelReview(state){
  running.get(state)?.terminate();running.delete(state);
  if(state.iso3d?.modelClash?.status==='RUNNING')state.iso3d.modelClash=null;
}
export function renderIsoModelReview(iso){
  let ready;
  try{ready=evaluateIsoReadiness(iso.doc,iso.solverMode,isoMaterialSolverConfig(iso));}
  catch(error){ready={blockers:['Model preflight: '+error.message],warnings:[],supportLinks:{}};}
  const check=current(iso,iso.modelClash)?iso.modelClash:null, report=check?.report;
  return `<section data-iso-model-review class="iso-edit-sec">
    <div class="iso-drawer-head"><strong>Model review</strong><button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button></div>
    <p>Drawing and input review only. No FEA or code-compliance result is produced here.</p>
    <p>Save the native project and open <a href="https://reallakshman19.github.io/Simplified_Analysis/" target="_blank" rel="noopener noreferrer">Simplified Analysis</a> → 3D Iso Draw → Open to analyze it.</p>
    ${ready.blockers.length?`<details class="iso-warn-box"><summary>${ready.blockers.length} handover input issues</summary><ul>${renderIsoSupportIssueList(ready.blockers,ready.supportLinks)}</ul></details>`:''}
    ${ready.warnings.length?`<details><summary>${ready.warnings.length} input notices</summary><ul>${renderIsoSupportIssueList(ready.warnings,ready.supportLinks)}</ul></details>`:''}
    <button type="button" class="iso-mini-btn" data-engineering-repair>Review model inputs</button>
    ${renderIsoBulkFixPanel(iso)}
    <div class="iso-edit-title">Physical clearances · As drawn only</div>
    <form data-iso-model-clash><label>Required clearance (mm)<input type="number" name="required" min="0" step="any" required value="${esc(check?.required??0)}"></label>
    <button type="submit" class="iso-mini-btn" ${check?.status==='RUNNING'?'disabled':''}>Check clearances</button></form>
    <output role="status">${check?.status==='RUNNING'?'Checking geometry…':check?.error?esc(check.error):report?`${report.rows.length} candidates · ${report.drawn.checked}/${report.drawn.total} pieces covered · ${report.drawn.uncovered.length} uncovered`:'Not checked for current geometry'}</output>
    ${report?`<ul>${report.rows.map(row=>`<li><button type="button" class="iso-mini-btn" data-model-clash-piece="${esc(row.ids[0])}">${esc(row.name)}</button> ${esc(row.severity)} · ${esc(row.drawnMm.toFixed(2))} mm</li>`).join('')}</ul>
       ${report.drawn.uncovered.length?`<details><summary>Uncovered geometry</summary><pre>${esc(JSON.stringify(report.drawn.uncovered,null,2))}</pre></details>`:''}
       <p>As-drawn envelope check; missing inputs and model assumptions are not a clearance certification.</p>`:''}
    </section>`;
}
export function bindIsoModelReview(host,state,rerender,canvas){
  bindIsoSupportIssueLinks(host.closest('[data-iso3d-workbench]')??host,state,rerender);
  const form=host.querySelector('[data-iso-model-clash]');
  if(!form)return;
  form.onsubmit=e=>{
    e.preventDefault();
    const iso=state.iso3d, required=Number(form.elements.required.value);
    if(!Number.isFinite(required)||required<0)return;
    disposeIsoModelReview(state);
    const check={nodes:iso.doc.nodes,segments:iso.doc.segments,pipeRows:iso.catalog?.pipeRows,rows:iso.catalog?.rows,required,status:'RUNNING'};
    iso.modelClash=check;
    let worker;
    const finish=data=>{
      worker?.terminate();if(running.get(state)===worker)running.delete(state);
      if(state.activeModule!=='3D Iso Draw'||state.iso3d.modelClash!==check||!current(state.iso3d,check))return;
      state.iso3d.modelClash={...check,...data,status:data.error?'ERROR':'DONE'};rerender();
    };
    try{
      worker=new Worker(new URL('./isoModelClashWorker.js',import.meta.url),{type:'module'});
      running.set(state,worker);
      worker.onmessage=e=>finish(e.data);worker.onerror=e=>finish({error:e.message||'Geometry review failed.'});
      worker.postMessage({doc:{nodes:check.nodes,segments:check.segments},required,componentRows:[...(check.pipeRows??[]),...(check.rows??[])]});
    }catch(error){finish({error:error.message});}
    rerender();
  };
  host.querySelectorAll('[data-model-clash-piece]').forEach(button=>button.onclick=()=>{
    const iso=state.iso3d,seg=iso.doc.segments.find(s=>s.id===button.dataset.modelClashPiece);
    if(!seg)return;
    const next=selectIsoCanvasTarget(iso,{kind:'segment',seg}),p=canvas._isoProj?.segProj.find(p=>p.id===seg.id),view=canvas._isoProj?.view;
    state.iso3d=p&&view?{...next,camera:{...iso.camera,panX:(iso.camera.panX??0)+view.width/2-(p.a.x+p.b.x)/2,panY:(iso.camera.panY??0)+view.height/2-(p.a.y+p.b.y)/2}}:next;
    rerender();
  });
}
