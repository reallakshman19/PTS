import {compareSpanRevisions} from './revisionComparison.js';
// Shared production task iterator: module worker and cooperative fallback.
import {analyzeSpan} from './spanAnalysis.js';
import {enumerateSupportDesigns,evaluateSupportDesign} from './supportOptimization.js';
import {parseBatchRows,assessBatchRow} from './batchSizing.js';
export function* runStudyTasks({kind,input,assets,settings,source,rows,baseline,current},onPlan=()=>{}){
 if(kind==='DESIGN'){
  const a=analyzeSpan(input,assets),plans=enumerateSupportDesigns(a.model,input,settings);
  onPlan({total:plans.length,ids:plans.map(p=>p.id)});
  for(const p of plans)yield {total:plans.length,result:evaluateSupportDesign(input,assets,p,settings)};
 }else if(kind==='BATCH'){
  const entries=parseBatchRows(rows);
  onPlan({total:entries.length,ids:entries.map(row=>row.index)});
  for(const row of entries)yield {total:entries.length,result:assessBatchRow(input,assets,row,source)};
 }else if(kind==='REVISION'){onPlan({total:1,ids:['REVISION']});yield {total:1,result:compareSpanRevisions(baseline,current)};}
 else throw Error('Unknown Pipe Span study type.');
}
