// Presentation-only grouping. Preserve existing internal calculation IDs and
// all numerical inputs/owners, including old saved sessions and handoffs.
const twoD=new Set(['loop','screening2d']);
const threeD=new Set(['simp','project']);
const utilities=new Set(['db','config','debug']);
export function analysisNavigation(state={},settings={}){
 const active=state.activeSubTab;
 const mode2d=twoD.has(active)?active:twoD.has(state.analysis2dMode)?state.analysis2dMode:'loop';
 const mode3d=active==='project'&&settings.showAdvanced3d===true?'project':active==='simp'?'simp':
   state.analysis3dMode==='project'&&settings.showAdvanced3d===true?'project':'simp';
 const group=active==='rack'||twoD.has(active)?'2d':threeD.has(active)?'3d':state.analysisDimension==='3d'?'3d':'2d';
 return {active,group,mode2d,mode3d,rackOpen:active==='rack',utility:utilities.has(active)?active:null};
}
export function rememberAnalysisView(state,tabId){
 const current=analysisNavigation(state,{showAdvanced3d:true});
 return {...state,activeSubTab:tabId,
  analysis2dMode:twoD.has(tabId)?tabId:current.mode2d,
  analysis3dMode:threeD.has(tabId)?tabId:current.mode3d,
  analysisDimension:tabId==='rack'||twoD.has(tabId)?'2d':threeD.has(tabId)?'3d':current.group};
}
export function analysisGroupTarget(state,settings,group){
 const nav=analysisNavigation(state,settings);
 return group==='3d'?nav.mode3d:nav.mode2d;
}
