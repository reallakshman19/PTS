import {traceMode,projectResultReceipt} from '../common/formulaTracePolicy.js';
import {supportDisplayLabel} from './supportDisplay.js';
import {GRAVITY_SCOPE,gravityCaseLabel} from './caseDisplay.js';
import {escapeSvgText as esc} from '../svg/safe.js';
import {rankSupportDesigns,protectedSupport} from './supportOptimization.js';
import {startSpanStudy} from './studyClient.js';
import {batchRunPlan,runCoverage,runContentDigests} from './studyReceipt.js';
const fmt=(x,d=3)=>Number.isFinite(x)?Number(x.toFixed(d)):'—';
const table=(heads,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+heads.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const tr=cells=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const select=(id,opts,value)=>'<select id="'+id+'">'+opts.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
const field=(id,label,value)=>'<label>'+label+'<input id="'+id+'" type="number" step="any" value="'+esc(value??'')+'"></label>';
const download=(name,value)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
export function renderDesignPanel(model,view){
 const s=view.designSettings??{};
 return '<h4>Support layout alternatives</h4><p class="span-small">Finite search, not a global optimum. Existing supports stay fixed unless selected below. Special restraint properties are protected. Every arrangement is evaluated in three gravity-weight cases (hydrotest weight only). Blank optional FIT/frequency targets are not ranked; within selected limits is not a general engineering approval.</p><div class="span-fields">'+
 field('span-design-grid','Chainage grid (m)',s.gridM??'')+field('span-design-minimum','Minimum separation (m)',s.minimumSpacingM??'')+field('span-design-count','Maximum new alternatives (plus existing)',s.maxAlternatives??'')+field('span-design-added','Maximum new supports',s.maxAdded??'')+
 '<label>New vertical support'+select('span-design-type',[['','Select'],['BEARING','Bearing'],['TWO_WAY','Two-way rigid']],s.newSupportType??'')+'</label><label>New lateral restraint'+select('span-design-lateral',[['','Not declared'],['PIN','Rigid lateral translation'],['FREE','Free lateral translation']],s.newLateral??'')+'</label><label>Objective'+select('span-design-objective',[['','Select'],['MIN_SUPPORTS','Fewest supports within selected limits'],['MIN_RATIO','Lowest worst utilization']],s.objective??'')+'</label>'+
 field('span-design-lof','Maximum applied FIT LOF (optional)',s.maxAppliedLof??'')+field('span-design-frequency','Minimum f1 Hz (optional)',s.minFrequencyHz??'')+
 '<label class="span-field-heading">Excluded regions: start,end m (one per line)<textarea id="span-design-excluded" rows="2">'+esc(s.excludedRegions??'')+'</textarea></label></div><details><summary>Existing supports permitted to move or remove</summary>'+model.supports.map(q=>'<label style="display:block"><input type="checkbox" data-span-design-movable="'+esc(q.supportUid??q.siteId)+'" '+(protectedSupport(q)?'disabled':(s.movableUids??[]).includes(q.supportUid??q.siteId)?'checked':'')+'> '+esc(supportDisplayLabel(q))+' @ '+fmt(q.chainageMm/1000)+' m'+(protectedSupport(q)?' · protected restraint':'')+'</label>').join('')+'</details>'+
 '<div class="span-region-head"><button type="button" id="span-design-run">Evaluate alternatives</button><button type="button" id="span-design-cancel" disabled>Cancel</button><button type="button" id="span-design-download" disabled>Export alternatives JSON</button></div><output id="span-design-status" role="status" aria-live="polite"></output><div id="span-design-results"></div>';
}
function selectedTargets(s){return 'Selected constraints: bending, deflection and bearing; thermal/stability when applicable; '+(s?.maxAppliedLof?'FIT LOF ≤ '+s.maxAppliedLof:'FIT target not selected')+'; '+(s?.minFrequencyHz?'first frequency ≥ '+s.minFrequencyHz+' Hz':'frequency target not selected')+'. '+GRAVITY_SCOPE;}
function resultsHtml(results,settings){
 return '<p class="span-small" data-span-design-scope>'+esc(selectedTargets(settings))+'</p>'+table(['Alternative','Supports (m)','Count','Worst ratio','Status','Case results',''],results.map(r=>tr([esc(r.id+' · '+r.change),esc(r.positions.map(p=>fmt(p.chainageMm/1000)).join(', ')),r.supportCount,fmt(r.worstRatio),esc((!r.constraintMatch?'Outside layout constraints · ':'')+r.disposition+(r.cases.some(c=>c.fitClassification?.status==='REVIEW_REQUIRED')?' · FIT class review required':'')),
 '<details><summary>3 cases</summary>'+table(['Gravity case','Bending','Defl. mm','Bearing','Entered/applied FIT LOF','Provisional auto LOF','Class review / FIT coverage','f1 Hz','Stability','Lift-off','Missing','Warnings'],r.cases.map(c=>tr([esc(gravityCaseLabel(c.name)),fmt(c.bending),fmt(c.deflectionMm),fmt(c.bearing),fmt(c.appliedLof),fmt(c.automaticAppliedLof),esc((c.fitClassification?.status??'Not assessed')+' / '+(c.fitStatus??'—')+(c.fitCoverage?' · '+c.fitCoverage.calculatedRows+'/'+c.fitCoverage.totalRows+' rows':'')+(c.fitClassification?.evidence?' · '+c.fitClassification.evidence:'')),fmt(c.f1Hz),fmt(c.stability),esc(c.liftOff.join(', ')||'—'),esc(c.missing.join(', ')||'—'),esc((c.warnings??[]).join(' · ')||'—')])))+'</details>',
 r.id==='EXISTING'?'—':'<button type="button" data-span-design-apply="'+esc(r.id)+'">Apply</button>'])));
}
export function renderBatchPanel(view){
 const s=view.batchSettings??{};
 return '<details class="span-batch-sizing"><summary>Batch catalogue sizing — three cases</summary><p class="span-small">One row per NPS,schedule,service[,custom density kg/m³]. Decimal or standard pipe fractions accepted. Review normalized sizes and exact source. Uses the current material, insulation and sizing limits; not a copy of the continuous support model.</p><label>Geometry source '+select('span-batch-source',[['','Select'],['DB','Live PipeSpec database'],['LEGACY','Legacy reference']],s.source??'')+'</label><label>Rows<textarea id="span-batch-rows" rows="4" placeholder="8,40,WATER&#10;10,40,CUSTOM,850">'+esc(s.rows??'')+'</textarea></label><div class="span-region-head"><button type="button" id="span-batch-run">Assess rows</button><button type="button" id="span-batch-cancel" disabled>Cancel</button><button type="button" id="span-batch-download" disabled>Export batch JSON</button></div><output id="span-batch-status" role="status"></output><div id="span-batch-results"></div></details>';
}
export function bindDesignPanels(host,state,view,analysis,assets,actions){
 const $=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)],panel=$('#span-mode-optimize');
 if(!panel)return;
 const val=id=>$('#'+id)?.value??'',settings=()=>({gridM:val('span-design-grid'),minimumSpacingM:val('span-design-minimum'),maxAlternatives:val('span-design-count'),maxAdded:val('span-design-added'),newSupportType:val('span-design-type'),newLateral:val('span-design-lateral'),objective:val('span-design-objective'),maxAppliedLof:val('span-design-lof'),minFrequencyHz:val('span-design-frequency'),excludedRegions:val('span-design-excluded'),movableUids:all('[data-span-design-movable]:checked').map(e=>e.dataset.spanDesignMovable)});
 const input=state.spanInput;
 let cancelled=false,running=false,results=[],usedSettings=null,invalidated=false,designJob=null,designMode='WORKER',designWarning=null,designPlan=null,designReceipt=null,designSnapshot=null;
 const out=$('#span-design-results'),status=$('#span-design-status'),run=$('#span-design-run'),cancel=$('#span-design-cancel'),exporter=$('#span-design-download');
 const invalidate=()=>{view.designSettings=settings();if(results.length||running||designReceipt){cancelled=true;invalidated=true;designJob?.cancel();results=[];designReceipt=null;out.innerHTML='';exporter.disabled=true;status.textContent='Design settings changed; evaluate again.';}};
 panel.querySelectorAll('input,select,textarea').forEach(e=>e.addEventListener('change',invalidate));
 cancel.addEventListener('click',()=>{cancelled=true;designJob?.cancel();});
 run.addEventListener('click',async()=>{
  if(running)return;cancelled=false;invalidated=false;running=true;observe();run.disabled=true;cancel.disabled=false;exporter.disabled=true;out.innerHTML='';results=[];designPlan=null;designReceipt=null;designSnapshot=null;
  try{
   usedSettings=settings();view.designSettings=usedSettings;designMode='WORKER';designWarning=null;
   designSnapshot={input:structuredClone(input),assets:structuredClone(assets),settings:structuredClone(usedSettings)};
   designJob=startSpanStudy({kind:'DESIGN',...designSnapshot},{onPlan:plan=>{designPlan=plan;},onMode:(m,w)=>{designMode=m;designWarning=w;status.textContent=w??'Calculating in worker…';},onResult:item=>{if(!panel.isConnected||invalidated){designJob?.cancel();return;}results.push(item.result);status.textContent='Evaluated '+results.length+' / '+item.total+' layouts × 3 cases · '+designMode+(designWarning?' · '+designWarning:'');}});
   const done=await designJob.promise;cancelled=done.cancelled;designMode=done.mode;designWarning=done.warning;
   if(!panel.isConnected||invalidated)return;
   designReceipt=runCoverage({kind:'DESIGN',plan:designPlan,results,terminal:cancelled?'CANCELLED':'COMPLETE',requestedAlternativeLimit:Number(usedSettings.maxAlternatives)});
   const ranked=rankSupportDesigns(results,usedSettings.objective);out.innerHTML=resultsHtml(ranked,usedSettings);
   status.textContent=(designReceipt.complete?'Complete. ':'Stopped. Partial run — ')+results.length+' / '+(designReceipt.requestedCount??'unknown')+' layouts / '+results.length*3+' case evaluations. '+designMode+(designWarning?' · '+designWarning:'')+'. Partial and exceeded alternatives remain visible.';
   exporter.disabled=false;
   out.querySelectorAll('[data-span-design-apply]').forEach(b=>b.addEventListener('click',()=>{const row=results.find(r=>r.id===b.dataset.spanDesignApply);if(!row||state.spanInput!==input)return;
     (actions.commitSpanSupportEdit??actions.updateSpanInput)(row.patch);}));
  }catch(e){if(panel.isConnected&&!invalidated&&designSnapshot){designReceipt=runCoverage({kind:'DESIGN',plan:designPlan,results,terminal:'FAILED',error:e.message,requestedAlternativeLimit:Number(usedSettings?.maxAlternatives)});status.textContent='Failed. Partial run — '+results.length+' / '+(designReceipt.requestedCount??'unknown')+' layouts. '+e.message;out.innerHTML=resultsHtml(rankSupportDesigns(results,usedSettings?.objective),usedSettings);exporter.disabled=false;}}
  finally{designJob=null;running=false;run.disabled=false;cancel.disabled=true;idle();}
 });
 exporter.addEventListener('click',async()=>{if(!designReceipt||!designSnapshot)return;const value={...designSnapshot,...designReceipt,executionMode:designMode,warning:designWarning,scope:selectedTargets(usedSettings),results:rankSupportDesigns(results,usedSettings.objective)};value.contentDigests=await runContentDigests(value);const mode=traceMode();download('pipe-span-alternatives.json',{...value,formulaTraceVisibility:mode,results:projectResultReceipt(value.results,mode)});});
 const batch=$('.span-batch-sizing'),bs=$('#span-batch-status'),br=$('#span-batch-run'),bc=$('#span-batch-cancel'),bd=$('#span-batch-download'),bo=$('#span-batch-results');
 if(!batch)return;
 let stopBatch=false,busy=false,rows=[],sourceUsed='',batchInvalidated=false,batchJob=null,batchMode='WORKER',batchWarning=null,batchAssets=null,batchPlan=null,batchReceipt=null,batchSnapshot=null;
 const detachObserver=new MutationObserver(()=>{if(!panel.isConnected)dispose();});
 const observe=()=>detachObserver.observe(host.ownerDocument.documentElement,{childList:true,subtree:true});
 const idle=()=>{if(!running&&!busy)detachObserver.disconnect();};
 const dispose=()=>{invalidated=true;batchInvalidated=true;designJob?.cancel();batchJob?.cancel();detachObserver.disconnect();};view.cancelStudies=dispose;
 const batchConfig=()=>({source:val('span-batch-source'),rows:val('span-batch-rows')});
 batch.querySelectorAll('textarea,select').forEach(el=>el.addEventListener('change',()=>{view.batchSettings=batchConfig();stopBatch=true;batchInvalidated=true;batchJob?.cancel();rows=[];batchReceipt=null;bd.disabled=true;bo.innerHTML='';bs.textContent='Inputs changed; assess again.';}));
 bc.addEventListener('click',()=>{stopBatch=true;batchJob?.cancel();});
 br.addEventListener('click',async()=>{
  if(busy)return;busy=true;observe();stopBatch=false;batchInvalidated=false;br.disabled=true;bc.disabled=false;bd.disabled=true;rows=[];batchPlan=null;batchReceipt=null;batchSnapshot=null;bo.innerHTML='';
  try{const config=batchConfig();view.batchSettings=config;sourceUsed=config.source;batchAssets=config.source==='DB'?{...assets,pipeRows:state.pipeCatalogRows??[]}:assets;batchMode='WORKER';batchWarning=null;
   batchSnapshot={input:structuredClone(input),assets:structuredClone(batchAssets),settings:structuredClone(config)};batchPlan=batchRunPlan(config.rows);
   batchJob=startSpanStudy({kind:'BATCH',input:batchSnapshot.input,assets:batchSnapshot.assets,source:config.source,rows:config.rows},{onPlan:plan=>{batchPlan=plan;},onMode:(m,w)=>{batchMode=m;batchWarning=w;bs.textContent=w??'Calculating in worker…';},onResult:item=>{if(!batch.isConnected||batchInvalidated){batchJob?.cancel();return;}rows.push(item.result);bs.textContent='Assessed '+rows.length+' / '+item.total+' rows · '+batchMode+(batchWarning?' · '+batchWarning:'');}});
   const done=await batchJob.promise;stopBatch=done.cancelled;batchMode=done.mode;batchWarning=done.warning;
   if(!batch.isConnected||batchInvalidated)return;
   bo.innerHTML=table(['Raw input','Normalized NPS','Exact source','OPE m','TEST m','EMPTY m','Governing screen m','Gravity case','Status / basis'],rows.map(r=>tr([esc(r.raw),fmt(r.nps),esc([...new Set(r.cases.map(c=>c.sourceId).filter(Boolean))].join(', ')||'—'),...['OPERATING','HYDROTEST','EMPTY'].map(n=>fmt(r.cases.find(c=>c.name===n)?.spacingM)),fmt(r.governing?.spacingM),esc(gravityCaseLabel(r.governing?.name)),esc(r.status+' · '+(r.governing?.sizingQualification??'UNAVAILABLE'))+(r.warnings.length?'<details><summary>Notes</summary>'+r.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>':'')])));
   batchReceipt=runCoverage({kind:'BATCH',plan:batchPlan,results:rows,terminal:stopBatch?'CANCELLED':'COMPLETE'});
   bs.textContent=(batchReceipt.complete?'Complete. ':'Stopped. Partial run — ')+rows.length+' / '+batchReceipt.requestedCount+' rows evaluated. '+batchMode+(batchWarning?' · '+batchWarning:'');bd.disabled=false;
  }catch(e){if(batch.isConnected&&!batchInvalidated&&batchSnapshot){batchReceipt=runCoverage({kind:'BATCH',plan:batchPlan,results:rows,terminal:'FAILED',error:e.message});bs.textContent='Failed. Partial run — '+rows.length+' / '+(batchReceipt.requestedCount??'unknown')+' rows. '+e.message;bd.disabled=false;}}finally{batchJob=null;busy=false;br.disabled=false;bc.disabled=true;idle();}
 });
 bd.addEventListener('click',async()=>{if(!batchReceipt||!batchSnapshot)return;const value={...batchSnapshot,...batchReceipt,source:sourceUsed,submittedRows:batchSnapshot.settings.rows.split(/\n/).filter(x=>x.trim()).map((raw,index)=>({index,raw})),executionMode:batchMode,warning:batchWarning,rows:[...rows]};value.contentDigests=await runContentDigests(value);const mode=traceMode();download('pipe-span-batch.json',{...value,formulaTraceVisibility:mode,rows:projectResultReceipt(value.rows,mode)});});
}
