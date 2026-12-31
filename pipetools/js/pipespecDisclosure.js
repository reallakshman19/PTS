// PipeSpec only: keep source warnings and active selections visible when
// optional facet/configuration controls are collapsed. Mobile uses its own
// existing drawing/filter controls and never inherits desktop visibility.
let preference=null;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={subtype:'Type',endType:'End',facing:'Face',classRating:'Class',pressureRating:'Rating',schedule:'Schedule',nps:'NPS',dn:'DN',standard:'Standard',materialFamily:'Material',ringNo:'Ring',attachmentRule:'Attachment',dataStatus:'Status'};
function expanded(){return preference??!window.matchMedia('(max-width:1400px)').matches;}
export function pipeSpecFilterBar(state){
 const filters=Object.entries(state.filters??{}).filter(([key,value])=>labels[key]&&value!=null&&value!=='');
 const family=state.filters?.component??'Catalogue';
 const count=state.rows?.length??0;
 const summary=family+' · '+count+(count===1?' row · ':' rows · ')+(filters.length?filters.map(([key,value])=>labels[key]+': '+String(value).replaceAll('_',' ')).join(' · '):'No additional manual filters');
 return '<div class="pipespec-filter-bar"><button type="button" data-pipespec-filter-toggle aria-expanded="'+expanded()+'" aria-controls="pipespec-type-options pipespec-config-options pipespec-search-options">'+(expanded()?'Hide filters':'Show filters')+'</button><span class="pipespec-active-filters" title="'+esc(summary)+'">'+esc(summary)+'</span><button type="button" class="catalog-quick-trigger" data-catalog-quick-open aria-haspopup="dialog" title="Export selected or filtered source records and compare components">Data &amp; export</button></div>';
}
export function bindPipeSpecFilterBar(host){
 const button=host.querySelector('[data-pipespec-filter-toggle]');
 if(!button)return;
 const targets=[['.type-group','pipespec-type-options'],['.filter-strip','pipespec-config-options'],['.search-facet-groups','pipespec-search-options']].flatMap(([selector,id])=>{
  const el=host.querySelector(selector);if(!el)return [];el.id=id;return [id];
 });
 button.setAttribute('aria-controls',targets.join(' '));
 function sync(){const open=expanded();host.dataset.pipespecExpanded=String(open);button.setAttribute('aria-expanded',String(open));button.textContent=open?'Hide filters':'Show filters';}
 button.addEventListener('click',()=>{preference=!expanded();sync();});
 sync();
 // Repaint owns the button; bind one breakpoint listener to the persistent host.
 if(!host.dataset.pipespecBreakpointBound){
  host.dataset.pipespecBreakpointBound='true';
  window.matchMedia('(max-width:1400px)').addEventListener('change',()=>{
   const current=host.querySelector('[data-pipespec-filter-toggle]');if(!current||preference!==null)return;
   const open=expanded();host.dataset.pipespecExpanded=String(open);current.setAttribute('aria-expanded',String(open));current.textContent=open?'Hide filters':'Show filters';
  });
 }
}
