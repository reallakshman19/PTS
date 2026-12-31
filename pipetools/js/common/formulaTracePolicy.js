import {loadSettings} from '../settings/settingsStore.js';
import {escapeSvgText as esc} from '../svg/safe.js';
export const TRACE_NOTICE='Formula visibility is a presentation preference, not IP security. Editable projects, benchmark evidence and lossless archives retain full data.';
export const traceMode=()=>loadSettings().formulaTraceMode;
export const traceFull=(mode=traceMode())=>mode==='full';
export const traceMasked=(mode=traceMode())=>mode==='masked';
export const tracePlaceholder=()=>'<span data-formula-trace-placeholder class="formula-trace-placeholder" role="img" aria-label="Formula detail masked"></span>';
export const traceDetail=(value,mode=traceMode())=>traceFull(mode)?esc(value):traceMasked(mode)?tracePlaceholder():'';
export const traceNotice=(mode=traceMode())=>'<p class="muted" data-formula-trace-notice>'+esc(mode==='full'?'Engineering review · Full formula detail':mode==='compact'?'Compact · Formula and substitution omitted':'Masked · Formula detail withheld')+'. '+esc(TRACE_NOTICE)+'</p>';

// Explicit trace rows only; preserve engineering method IDs, code clauses, warnings,
// input models and signed numerical results. No changes to calculation objects.
export function projectTraceRows(rows,mode){
 if(traceFull(mode))return rows;
 return (rows??[]).map(row=>{const {formula,expression,inputs,values,...rest}=row;const refs=Object.fromEntries(Object.entries(inputs??{}).filter(([k,v])=>['source','sourceId','physicalUid','sectionId','methodId','caseName','zoneId'].includes(k)&&typeof v==='string'));return {...rest,...(Object.keys(refs).length?{provenance:refs}:{}),traceVisibility:mode};});
}
export function projectResultReceipt(value,mode=traceMode()){
 if(traceFull(mode)||value==null||typeof value!=='object')return value;
 const seen=new WeakMap();
 const visit=x=>{
  if(x==null||typeof x!=='object'||ArrayBuffer.isView(x))return x;
  if(seen.has(x))return seen.get(x);
  const out=Array.isArray(x)?[]:{};seen.set(x,out);
  const fitRow=typeof x.source==='string'&&x.source.startsWith('CRF-4-1 FIT.xlsm')&&Object.hasOwn(x,'lof')&&Object.hasOwn(x,'category')&&Object.hasOwn(x,'odMm');
  for(const [key,v] of Object.entries(x)){
   if(fitRow&&['a','b','form'].includes(key))continue;
   if(fitRow&&key==='refined'&&v&&typeof v==='object'){const {a,b,form,...rest}=v;out[key]=visit(rest);continue;}
   if((key==='formulaTrace'||key==='engineeringTrace')&&Array.isArray(v)){out[key]=projectTraceRows(v,mode);continue;}
   // Section spacing audit: keep rule sources and missing data, not substitutions.
   if(key==='audit'&&v&&typeof v==='object'&&typeof v.formula==='string'&&v.terms&&v.operands){const {formula,terms,operands,...rest}=v;out[key]={...visit(rest),traceVisibility:mode};continue;}
   // Modal numerical quadratic forms are intermediate arithmetic; frequencies and residuals remain.
   if((key==='quadratic'||key==='rayleighEigenvalue')&&Object.hasOwn(x,'frequencyHz'))continue;
   out[key]=visit(v);
  }
  return out;
 };
 return visit(value);
}
export function reportReceipt(value,mode=traceMode()){
 const projected=projectResultReceipt(value,mode);return {...projected,formulaTraceVisibility:mode};
}
