// The run certificate is a coverage receipt, not a claim of engineering approval.
// Content hashes identify the exact serialized inputs/settings/sources in the export.
export function batchRunPlan(rows){
 const entries=String(rows??'').split(/\n/).filter(x=>x.trim());
 return {total:entries.length,ids:entries.map((_,index)=>index)};
}
export function runCoverage({kind,plan,results,terminal='COMPLETE',error=null,requestedAlternativeLimit=null}){
 const processedIds=results.map(r=>kind==='BATCH'?r.index:r.id);
 const requestedIds=plan?.ids??null,requestedCount=plan?.total??null;
 const processedCount=processedIds.length,processedSet=new Set(processedIds);
 const omittedIds=requestedIds===null?null:requestedIds.filter(id=>!processedSet.has(id));
 const complete=terminal==='COMPLETE'&&requestedCount!==null&&processedCount===requestedCount&&processedSet.size===processedCount&&omittedIds?.length===0;
 return {schema:'PIPE_SPAN_RUN_COVERAGE_V1',runStatus:complete?'COMPLETE':terminal==='COMPLETE'?'PARTIAL':terminal,
  complete,requestedCount,processedCount,requestedIds,processedIds,omittedIds,
  ...(kind==='DESIGN'?{requestedAlternativeLimit}:{}),error};
}
export async function runContentDigests({input,settings,assets}){
 const digest=async v=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,'0')).join('');
 try{return {algorithm:'SHA-256 of UTF-8 JSON.stringify',input:await digest(input),settings:await digest(settings),sources:await digest(assets)};}
 catch{return {algorithm:null,input:null,settings:null,sources:null,warning:'Content digest unavailable in this environment. Exact serialized input, settings and sources are retained.'};}
}
