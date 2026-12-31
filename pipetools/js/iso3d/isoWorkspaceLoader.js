/** Load the isolated authoring workspace only when its tab is requested. */
let ui=null,pending=null,error=null;
export function isoWorkspaceUi(state,actions){
  if(ui)return ui;
  if(!pending&&!error)pending=import('./ui.js').then(module=>{
    ui=module;pending=null;
    if(state.activeModule==='3D Iso Draw')actions.rerender?.(true);
  },reason=>{
    error=String(reason.message??reason);pending=null;
    if(state.activeModule==='3D Iso Draw')actions.rerender?.(true);
  });
  return null;
}
export function isoWorkspacePlaceholder(host,state,actions){
  const box=document.createElement('p');
  box.role='status';
  box.textContent=error?'Could not load 3D Iso Draw.':'Loading 3D Iso Draw…';
  if(error){
    const retry=document.createElement('button');
    retry.type='button';retry.textContent='Retry';retry.onclick=()=>{
      error=null;isoWorkspaceUi(state,actions);isoWorkspacePlaceholder(host,state,actions);
    };
    box.append(' ',retry);
  }
  host.replaceChildren(box);
}
export function disposeLoadedIsoWorkspace(state){ui?.disposeIso3d(state);}
