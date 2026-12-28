import {previewCii14ContactLawReview,applyCii14ContactLawReview} from '../../../src/iso3d/cii14/ciiContactLawReview.js';
import {isoSupportLinkEsc as esc} from './isoSupportFocus.js';
const current=iso=>iso.ciiContactPreview?.doc===iso.doc?iso.ciiContactPreview:{doc:iso.doc,confirmed:false,line:''};
export function renderCiiContactLaw(iso){
 if(!iso.doc.cii14SourceReview)return '';
 const s=current(iso),saved=iso.doc.cii14SourceReview.contactLawReview,r=saved??s.preview?.receipt,row=r?.rows.find(x=>String(x.line)===s.line);
 return `<details class="iso-warn-box" data-cii-contact-law ${s.open||s.confirmed||saved?'open':''}><summary>Review actual native REST, guide and line-stop laws</summary><p>Signed global REST; exact carrier-local guide and line-stop. Original gap, friction, stiffness and native rigid-sentinel comparison. Other native restraint laws remain HOLD.</p>
 ${saved?'':`<label><input type="checkbox" data-cii-contact-confirm ${s.confirmed?'checked':''}> Confirm native contact law evidence only</label><button type="button" class="iso-mini-btn" data-cii-contact-preview ${iso.editMode&&s.confirmed?'':'disabled'}>Preview actual native contact laws</button>`}
 ${s.error?`<p role="alert">${esc(s.error)}</p>`:''}
 ${r?`<section data-cii-contact-receipt><p>${r.totals.rows} original source rows · ${r.totals.positiveFriction} positive-friction rests · ${r.totals.guides} guides · ${r.totals.lineStops} line stops · ${r.totals.unresolved} other native rows held.</p>
 <label>Original native contact row <select data-cii-contact-row><option value="">Select native contact row</option>${r.rows.map(x=>`<option value="${x.line}" ${String(x.line)===s.line?'selected':''}>${x.station} · ${esc(x.role)} · μ ${x.frictionCoefficient} · E${x.carrierElement}</option>`).join('')}</select></label>
 ${row?`<p>Station ${row.station} · native line ${row.line} · ${esc(row.basis)} · axis ${row.axis.map(x=>x.toFixed(8)).join(' / ')} · gap ${row.gapMm} mm · μ ${row.frictionCoefficient} · original K ${row.normalStiffnessNPerMm} N/mm · ${esc(row.stiffnessBasis)}</p>`:''}
 ${saved?'':'<button type="button" class="iso-apply-btn" data-cii-contact-apply>Accept native contact law evidence</button><button type="button" class="iso-mini-btn" data-cii-contact-cancel>Cancel</button>'}<p>${saved?'Saved native contact evidence.':'Preview only.'} Production remains HOLD.</p></section>`:''}</details>`;
}
export function bindCiiContactLaw(root,state,commit,rerender){
 const panel=root.querySelector('[data-cii-contact-law]');if(!panel)return;const s=current(state.iso3d);state.iso3d.ciiContactPreview=s;panel.ontoggle=()=>{if(panel.isConnected)s.open=panel.open;};
 const live=()=>state.iso3d.doc===s.doc&&state.iso3d.ciiContactPreview===s;
 const bind=(k,fn)=>{const el=panel.querySelector('[data-cii-contact-'+k+']');if(el)el.onclick=fn;};
 const c=panel.querySelector('[data-cii-contact-confirm]');if(c)c.onchange=()=>{s.confirmed=c.checked;s.preview=null;rerender();};
 const select=panel.querySelector('[data-cii-contact-row]');if(select)select.onchange=()=>{s.line=select.value;rerender();};
 bind('preview',async()=>{if(!state.iso3d.editMode)return;const p=await previewCii14ContactLawReview(s.doc,s.confirmed);if(!live())return;s.preview=p.ok?p:null;s.error=p.ok?null:p.reason;rerender();});
 bind('apply',()=>{if(!live()||!state.iso3d.editMode)return;const d=applyCii14ContactLawReview(s.doc,s.preview);if(d)commit(d,'Reviewed actual native contact laws');});
 bind('cancel',()=>{s.preview=null;rerender();});
}
