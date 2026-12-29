import {analysisNavigation} from './analysisNavigationModel.js';
import {setBundleSubTab} from './bundleState.js';
import {esc} from './bundleForm.js';

export function rackPopupMarkup(content,state,settings){
 const name=analysisNavigation(state,settings).mode2d==='screening2d'?'2D screening':'Thermal loop';
 return `<section class="analysis-rack-context" aria-label="2D analysis"><h2>2D · ${esc(name)}</h2><p>Batch Rack is open. Close it to return to this calculation.</p></section>
 <dialog open id="analysis-rack-popup" class="analysis-rack-popup" aria-labelledby="analysis-rack-title" aria-modal="false" data-static-workspace-scroll>
  <div class="analysis-rack-popup-head"><div><h2 id="analysis-rack-title">Batch Rack</h2><p>2D / ${esc(name)} · ${state.wholeRackView?'Whole-rack project':state.rackRows.length+' independent line(s)'}</p></div><button type="button" class="analysis-rack-close" data-analysis-rack-close aria-label="Close Batch Rack">Close ×</button></div>
  ${content}
 </dialog>`;
}
export function bindRackPopup(host,state,actions,wasOpen){
 const popup=host.querySelector('#analysis-rack-popup');
 if(!popup)return;
 const close=()=>{
  actions.updateBundleState?.(prev=>setBundleSubTab(prev,analysisNavigation(prev,state.settings).mode2d));
  requestAnimationFrame(()=>requestAnimationFrame(()=>host.ownerDocument.querySelector('[data-bundle-nav="rack"]')?.focus({preventScroll:true})));
 };
 popup.querySelector('[data-analysis-rack-close]')?.addEventListener('click',close);
 popup.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
 if(!wasOpen)popup.querySelector('[data-analysis-rack-close]')?.focus({preventScroll:true});
}
