import {nominalPipeSection,nominalSectionValues,sectionNumber} from '../pipeSectionReceipt.js';
import {bundlePipeSection} from './bundleProperties.js';
import {solverInputKey} from '../network3d/solveCache.js';
import {esc} from './bundleForm.js';

// Evidence of user's review of these exact standalone inputs, not an approval,
// material certification, or change to engineering solver status.
function reviewInputs(state,tab){
 const inputs=tab==='loop'?[state.loop]:tab==='rack'?state.rackRows:tab==='simp'?[state.simpHeader,...state.simpSegments]:[state.screening2d];
 const rows=state.pipeCatalogRows??[];
 const sections=tab==='screening2d'?[]:inputs.map(r=>{
  const h=state.simpHeader;
  const selected=tab==='simp'&&r!==h?(r.nps||r.sch||r.sectionRef?{...h,...r,nps:r.nps||h.nps,sch:r.sch||h.sch,sectionRef:r.sectionRef??null}:h):r;
  return bundlePipeSection(selected,rows);
 });
 return {inputs,sections};
}
function keyFor(state,tab,snapshot){return solverInputKey('bundle-user-input-review/v1',{tab,units:state.units,globals:state.globals,...snapshot,handoffSource:state.handoffSource,advancedMethods:state.advancedMethods===true});}
export function bundleReviewKey(state,tab){return keyFor(state,tab,reviewInputs(state,tab));}
export function renderBundleInputReview(state,tab) {
 const snapshot=reviewInputs(state,tab),key=keyFor(state,tab,snapshot),reviewed=state.inputReview?.[tab]===key;
 const sources=tab==='loop'?[state.loop]:tab==='rack'?state.rackRows:tab==='simp'?[state.simpHeader,...state.simpSegments]:[];
 const copyIds=[...new Set(sources.map(row=>row.linkedLineId).filter(v=>v!=null))];
 const sourceIds=[...new Set(snapshot.sections.map(section=>section.sourceId??section.basis).filter(v=>v!=null))];
 const compact=typeof globalThis.matchMedia==='function'&&globalThis.matchMedia('(max-width: 760px)').matches;
 const origin=[copyIds.length?'Section Designer editable copies: '+copyIds.join(', '):'',sourceIds.length?'Resolved pipe source: '+sourceIds.join(', '):''].filter(Boolean).join(' · ');
 return `<div class="solver-notice" data-bundle-input-review-status="${reviewed?'reviewed':'unreviewed'}"><strong>${reviewed?'User reviewed these inputs':'Unreviewed example/default-based draft'}</strong><details class="solver-disclosure" data-n3-section="bundle-input-review-${esc(tab)}" ${compact?'':'open'}><summary>Input basis and review details</summary><p>${reviewed?'Review applies to these exact input values and source records. It is not engineering approval.':'Start-up examples and inherited defaults may remain, even after an edit or source copy. Check geometry, material, loading, and allowable before use.'}</p>${origin?'<p>'+esc(origin)+'</p>':''}${renderResolvedSections(state,tab,snapshot)}</details><button type="button" data-bundle-review-inputs="${esc(tab)}">${reviewed?'Clear input review':'Mark inputs reviewed'}</button></div>`;
}
export function markBundleInputReview(state,tab,key,reviewed) {
 const inputReview={...state.inputReview};
 if(reviewed)delete inputReview[tab];else inputReview[tab]=key;
 return {...state,inputReview};
}

// Display the resolver's current geometry, not the historical transfer banner.
// The nominal geometric values are explanatory, not effective design properties.
function renderResolvedSections(state,tab,{inputs,sections}){
 if(!sections.length)return '';
 const imperial=state.units==='Imperial';
 const entries=sections.map((section,i)=>{
  const r=inputs[i], label=tab==='rack'?'Rack line '+(r.id??i+1):tab==='simp'?(i===0?'Default section':'Segment '+(r.id??i)):'Loop';
  const row=(state.pipeCatalogRows??[]).find(candidate=>candidate.id===section.sourceId);
  const ref=r.sectionRef??(tab==='simp'?state.simpHeader.sectionRef:null);
  const sourceGrade=row?.material??row?.materialFamily??(ref?.id===section.sourceId?ref.materialRaw:null);
  const geometry=nominalPipeSection(section.odMm,section.wallMm);
  const source=section.sourceId??'No exact source ID';
  const file=row?.source??(ref?.id===section.sourceId?ref.source:null);
  const sourceRow=row?.sourceRow??row?.sourceRowNumber??(ref?.id===section.sourceId?ref.sourceRow:null);
  return '<li data-resolved-section="'+esc(label)+'"><strong>'+esc(label)+'</strong> · '+esc(section.basis)+' · <span title="'+esc([file,sourceRow!=null?'Row '+sourceRow:null].filter(Boolean).join(' · '))+'">'+esc(source)+'</span>'+
   '<br>Source material: '+esc(sourceGrade||'Not stated')+' · Calculation material: '+esc(r.mat??state.simpHeader?.mat??'Not stated')+
   '<br>'+ (geometry?nominalSectionValues(geometry,imperial).map(([name,value,unit])=>esc(name)+' '+esc(sectionNumber(value))+' '+unit).join(' · '):'<strong>Geometry unavailable or invalid</strong>')+
   (section.warnings?.length?'<br>'+esc(section.warnings.join(' ')):'')+'</li>';
 });
 return '<details data-bundle-resolved-sections open><summary>Active resolved pipe geometry ('+sections.length+')</summary><p>Nominal geometry only; corrosion, tolerance, material properties and allowable are separate inputs.</p><ul>'+entries.join('')+'</ul></details>';
}
