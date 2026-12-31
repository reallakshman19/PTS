// Blank, explicit zero and malformed numbers are distinct engineering inputs.
const bundlePositive=new Set(['rackPipeDensityKgM3','freqFactorC','insulationDensity','designFactor','rackAllowableStressPsi','rackMinFrequencyHz']);
export function parseNumericDefault(group,key,raw){
  if(typeof raw!=='number'&&typeof raw!=='string')return {ok:false,reason:'Enter a finite number.'};
  if(typeof raw==='string'&&!raw.trim())return {ok:false,reason:'Blank is not zero. Enter a value or retain the previous default.'};
  const value=Number(raw);
  if(!Number.isFinite(value))return {ok:false,reason:'Enter a finite number.'};
  const positive=group==='pipeSpanDefaults'?key!=='vapourDensityKgM3':bundlePositive.has(key);
  if(positive&&value<=0)return {ok:false,reason:'Value must be greater than zero.'};
  if(!positive&&key!=='ambientTemp'&&value<0)return {ok:false,reason:'Value must not be negative.'};
  return {ok:true,value};
}
export function validNumericPatch(group,patch){
  return Object.fromEntries(Object.entries(patch??{}).flatMap(([key,value])=>{
    const parsed=parseNumericDefault(group,key,value);
    return parsed.ok?[[key,parsed.value]]:[];
  }));
}

// Existing model values are not preferences; only explicitly edited default keys apply.
export function applyChangedNumericDefaults(current,resolved,patch){
  const changed=Object.fromEntries(Object.keys(patch??{}).filter(key=>Object.hasOwn(resolved,key)).map(key=>[key,resolved[key]]));
  return Object.keys(changed).length?{...current,...changed}:current;
}
