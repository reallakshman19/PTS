// The canvas and editor docks have independent scroll ownership on desktop.
// Capture before replacement and restore after render, rather than scroll the canvas.
const selectors=['.sd-left-dock','.sd-plan-body','.sd-lower-scroll','.sd-table-body','.sd-terminal-body'];
export function captureSectionScroll(root) {
  return selectors.map(selector=>{const el=root.querySelector(selector);return [selector,el?.scrollTop??0,el?.scrollLeft??0];});
}
export function restoreSectionScroll(root, saved) {
  for(const [selector,top,left] of saved){const el=root.querySelector(selector);if(el){el.scrollTop=top;el.scrollLeft=left;}}
  for(const button of root.querySelectorAll('[data-sd-mobile-panel]'))button.addEventListener('click',()=>{
    const id=button.dataset.sdMobilePanel;
    const target=root.querySelector({model:'#sd-preview',inputs:'#sd-inputs',results:'#sd-results',plans:'#sd-plan-dock'}[id]);
    if(!target)return;
    const disclosure=target.closest('details');if(disclosure)disclosure.open=true;
    target.scrollIntoView({block:'start'});target.focus?.({preventScroll:true});
  });
}
export function sectionMobileNav() {
  return '<nav class="sd-mobile-navigation" aria-label="Section designer panes">'+[['model','Model'],['inputs','Pipes'],['results','Results'],['plans','Plans']].map(([key,label])=>'<button type="button" data-sd-mobile-panel="'+key+'">'+label+'</button>').join('')+'</nav>';
}
