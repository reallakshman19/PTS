import {previewCii14ExactBendGroup,applyCii14ExactBendGroup} from '../../../src/iso3d/cii14/ciiExactBendGroup.js';
import {isoSupportLinkEsc as esc} from './isoSupportFocus.js';
const current=iso=>iso.ciiExactGroupPreview?.doc===iso.doc?iso.ciiExactGroupPreview:{doc:iso.doc,selected:[],rounding:false,nativeStations:false};
export function renderCiiExactBendGroup(iso){
 const review=iso.doc.cii14SourceReview;if(!review)return '';
 const s=current(iso),saved=review.exactBendGroup,p=saved??s.preview?.review,bends=iso.doc.sourceMap.graph.components.filter(c=>c.rawAttributes?.['CII-ELEMENT-TYPE']==='BEND');
 if(!bends.length)return '';
 return `<details class="iso-warn-box" data-cii-exact-group ${s.selected.length||saved?'open':''}><summary>Rebuild exact native circular bend group</summary>
 <p>Explicit alternative to sequential import fitting. Rebuild from original point topology, retain native radius and actual turn angle, and report unresolved or micro-scale straight spans. Original analysis stays HOLD.</p>
 ${saved?'':`<button type="button" class="iso-mini-btn" data-cii-exact-group-all>Select all original bends</button>
 ${bends.map(c=>`<label><input type="checkbox" data-cii-exact-group-row="${esc(c.id)}" ${s.selected.includes(c.id)?'checked':''}> ${esc(c.id)} · ${esc(c.rawAttributes.ANGLE)}° · R ${esc(c.rawAttributes['BEND-RADIUS-MM'])} mm</label>`).join('')}
 <label><input type="checkbox" data-cii-exact-group-rounding ${s.rounding?'checked':''}> Include explicitly reviewed tangent station roundoff corrections (≤ 0.002 mm; protected stations require native corroboration)</label>
 <label><input type="checkbox" data-cii-exact-group-native ${s.nativeStations?'checked':''}> Retain verified native bend-end force/restraint station evidence at physical far tangent (no load transfer)</label>
 <button type="button" class="iso-mini-btn" data-cii-exact-group-preview ${iso.editMode&&s.selected.length?'':'disabled'}>Preview exact native bend group</button>`}
 ${s.error?`<p role="alert">${esc(s.error)}</p>`:''}
 ${p?`<section data-cii-exact-group-receipt><p>${p.receipts.length} exact circular bends · ${saved?iso.doc.nodes.length:s.preview.nodes.length} nodes · ${saved?iso.doc.segments.length:s.preview.segments.length} members · ${p.roundingMoves.length} reviewed station roundoff corrections.</p>
 ${p.nativeStations?.map(x=>`<p>Original native station ${x.station}: ${x.records.length} force/restraint records · ${x.aliasOnly?'coincident station alias only':'station identity retained'} · mechanics HOLD.</p>`).join('')??''}
 ${p.roundingMoves.map(x=>`<p>Station ${esc(x.station)} · correction ${x.correctionMm.toFixed(6)} mm.</p>`).join('')}
 ${p.shortSpans.map(x=>`<p>HOLD · ${esc(x.sourceComponentId)} · retained ${x.lengthMm.toFixed(9)} mm micro-span; not deleted or merged.</p>`).join('')}
 ${saved?'<p>Saved exact-radius group. Production remains HOLD.</p>':'<button type="button" class="iso-apply-btn" data-cii-exact-group-apply>Apply reviewed exact bend group</button><button type="button" class="iso-mini-btn" data-cii-exact-group-cancel>Cancel</button>'}</section>`:''}</details>`;
}
export function bindCiiExactBendGroup(root,state,commit,rerender){
 const panel=root.querySelector('[data-cii-exact-group]');if(!panel)return;const s=current(state.iso3d);state.iso3d.ciiExactGroupPreview=s;
 const live=()=>state.iso3d.doc===s.doc&&state.iso3d.ciiExactGroupPreview===s;
 const bind=(k,fn)=>{const el=panel.querySelector('[data-cii-exact-group-'+k+']');if(el)el.onclick=fn;};
 bind('all',()=>{s.selected=[...panel.querySelectorAll('[data-cii-exact-group-row]')].map(e=>e.dataset.ciiExactGroupRow);s.preview=null;rerender();});
 for(const e of panel.querySelectorAll('[data-cii-exact-group-row]'))e.onchange=()=>{s.selected=e.checked?[...s.selected,e.dataset.ciiExactGroupRow]:s.selected.filter(x=>x!==e.dataset.ciiExactGroupRow);s.preview=null;rerender();};
 const c=panel.querySelector('[data-cii-exact-group-rounding]');if(c)c.onchange=()=>{s.rounding=c.checked;s.preview=null;rerender();};
 const n=panel.querySelector('[data-cii-exact-group-native]');if(n)n.onchange=()=>{s.nativeStations=n.checked;s.preview=null;rerender();};
 bind('preview',async()=>{if(!state.iso3d.editMode)return;const p=await previewCii14ExactBendGroup(s.doc,s.selected,{rounding:s.rounding,retainNativeStations:s.nativeStations});if(!live())return;s.preview=p.ok?p:null;s.error=p.ok?null:p.error;rerender();});
 bind('apply',()=>{if(!live()||!state.iso3d.editMode)return;const d=applyCii14ExactBendGroup(s.doc,s.preview);if(d)commit(d,'Rebuilt exact reviewed native bend group');});
 bind('cancel',()=>{s.preview=null;s.error=null;rerender();});
}
