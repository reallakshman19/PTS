import {analysisNavigation,analysisGroupTarget} from './analysisNavigationModel.js';
import {setBundleSubTab} from './bundleState.js';
import {esc} from './bundleForm.js';

export function renderBundleInfo(host,state={},actions={}){
 if(!host)return;
 const b=state.bundleState??{},nav=analysisNavigation(b,state.settings);
 const tab=(group,label)=>`<button type="button" class="bundle-nav-btn ${nav.group===group?'active':''}" role="tab" id="analysis-tab-${group}" data-analysis-tab="${group}"${group==='3d'?' data-bundle-nav="simp"':''} aria-selected="${nav.group===group}" aria-controls="analysis-workspace-panel" tabindex="${nav.group===group?0:-1}">${label}</button>`;
 const option=(id,label,selected)=>`<option value="${id}" ${id==='simp'?'':'data-bundle-nav="'+id+'"'}${selected===id?' selected':''}>${esc(label)}</option>`;
 const mode=nav.group==='2d'
  ?`<label class="analysis-nav-select">Calculation <select data-analysis-mode aria-label="2D calculation">${option('loop','Thermal loop',nav.mode2d)}${option('screening2d','2D screening',nav.mode2d)}</select></label><button type="button" class="analysis-rack-launch" data-bundle-nav="rack" aria-haspopup="dialog" aria-expanded="${nav.rackOpen}" aria-controls="analysis-rack-popup">Batch Rack <span aria-hidden="true">↗</span></button>`
  :state.settings?.showAdvanced3d===true?`<label class="analysis-nav-select">Calculation <select data-analysis-mode aria-label="3D calculation">${option('simp','Simplified 3D',nav.mode3d)}${option('project','Shared engineering project',nav.mode3d)}</select></label>`:'';
 const settings=`<label class="analysis-nav-select analysis-utilities">Utilities <select data-analysis-utility aria-label="Analysis utilities"><option value="">Choose…</option>${option('db','SPL2 database',nav.utility)}${option('config','Defaults / configuration',nav.utility)}${option('debug','Diagnostics',nav.utility)}</select></label>`;
 host.innerHTML=`<nav class="solver-tools analysis-navigation" aria-label="Analysis workspace">
 <div class="analysis-primary-tabs" role="tablist" aria-label="Analysis dimension">${tab('2d','2D')}${tab('3d','3D')}</div>
 <div class="analysis-secondary-tools">${mode}${settings}${nav.utility?'<button type="button" data-analysis-return>Back to calculation</button>':''}</div></nav>`;
 const choose=id=>{
  if(!id||id===b.activeSubTab)return;
  const selected=host.closest('.workspace');selected?.scrollTo({top:0});
  actions.updateBundleState?.(prev=>setBundleSubTab(prev,id));
 };
 const go=group=>choose(analysisGroupTarget(b,state.settings,group));
 for(const el of host.querySelectorAll('[data-analysis-tab]')){
  el.addEventListener('click',()=>go(el.dataset.analysisTab));
  el.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const target=e.key==='Home'?'2d':e.key==='End'?'3d':el.dataset.analysisTab==='2d'?'3d':'2d';
   if(target===nav.group)return;
   go(target);
   requestAnimationFrame(()=>requestAnimationFrame(()=>host.querySelector('[data-analysis-tab="'+target+'"]')?.focus()));
  });
 }
 host.querySelector('[data-analysis-mode]')?.addEventListener('change',e=>choose(e.target.value));
 host.querySelector('[data-analysis-utility]')?.addEventListener('change',e=>choose(e.target.value||analysisGroupTarget(b,state.settings,nav.group)));
 host.querySelector('[data-analysis-return]')?.addEventListener('click',()=>go(nav.group));
 host.querySelector('[data-bundle-nav="rack"]')?.addEventListener('click',()=>nav.rackOpen?go('2d'):choose('rack'));
}
