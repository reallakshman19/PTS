// Coverage belongs to the actual selected-study receipt, not the registry or a benchmark tally.
const workspaces=[
  ['PIPE_SPEC','Pipe and Fitting data',null,'Catalogue records are not qualified by this project validation.'],
  ['PIPE_SPAN','Pipe Support Span',null,'Open the Span study to run and export its own analysis.'],
  ['SECTION_DESIGNER','Section Designer','PIPE_RACK','Selected rack line and requested case only.'],
  ['ANALYSIS','Analysis','LINKED_SIMPLIFIED','Linked Simplified case only; independent loop, beam and Batch Rack not included.'],
  ['NETWORK','3D Stress & Network','NETWORK_3D','Current Network source and supported static case only.'],
  ['REPORTS','Reports',null,'Built-in reference verification is separate from project validation.'],
  ['SETTINGS','Settings',null,'Preferences are not an engineering calculation.'],
];
export function reportCoverage(report,stale=false,benchmark=null) {
  return workspaces.map(([id,label,key,scope])=>{
    const result=key&&report?.workspaces?.find(w=>w.workspace===key);
    const status=result?(stale?'STALE':result.status??'NOT_RUN'):id==='SETTINGS'?'NOT_APPLICABLE':'NOT_RUN';
    return {id,label,scope,status,sourceId:result?.sourceId??null,caseId:result?.caseId??null,methodId:result?.methodId??null,revision:result?.revision??null,...(id==='REPORTS'?{referenceStatus:benchmark?.status??'NOT_RUN'}:{})};
  });
}
function summarizeProject(report){
  if(!report)return null;
  const {schema,runId,runAt,scope,counts}=report;
  return {schema,runId,runAt,scope,counts,workspaces:report.workspaces.map(w=>({
    workspace:w.workspace,status:w.status,sourceId:w.sourceId,sourceKind:w.sourceKind,caseId:w.caseId,requestedCaseId:w.requestedCaseId,revision:w.revision,methodId:w.methodId,
    rows:w.rows.map(r=>({id:r.id,title:r.title,status:r.status,details:r.details})),
  }))};
}
export function buildReportReceipt({bench=null,summary=null,report=null,stale=false,rackLines=[],globalSettings={},full=false}={}){
  const projectStatus=report?(stale?'STALE':'EXECUTED'):'NOT_RUN';
  const benchmarkStatus=bench?.status??'NOT_RUN';
  return {schema:'pipetools-suite-report/v2',reportFormat:full?'FULL':'SUMMARY',scope:'REFERENCE_AND_SELECTED_PROJECT',
    benchmarkStatus,projectStatus,qualification:'ADVISORY_ONLY',coverage:reportCoverage(report,stale,bench),summary,
    warnings:[...(bench?[]:['Built-in reference benchmarks not run; no benchmark pass claimed.']),...(report?[]:['Current selected project validation not run.']),...(stale?['Historical project results: current inputs differ from the validated snapshot.']:[])],
    benchmarkReport:full?bench:bench?{status:bench.status,runId:bench.runId,runAt:bench.runAt,passed:bench.passed,total:bench.total}:null,
    activeProjectValidation:full?report:summarizeProject(report),activeProjectStale:Boolean(stale),
    ...(full?{rackLines,globalSettings,currentInputsSeparateFromValidationSnapshot:true}:{}),
  };
}
