import { normalizeMaterialKey } from '../../../src/engine/props/materialProps.js';

const clean=value=>String(value??'').trim();

// Identity and grade are catalogue facts; neither establishes qualified modulus,
// allowable or density. Duplex families cannot be substituted by either QMS table.
export function pipeHandoffMaterial(row={}) {
  const declared=clean(row.material ?? row.materialGrade);
  const grade=/^(CS|SS|Carbon Steel|Stainless Steel|Austenitic Stainless Steel)$/i.test(declared)?'':declared;
  const sourceFamily=clean(row.materialFamily).toUpperCase();
  const key=normalizeMaterialKey(declared||sourceFamily);
  const namedFamily=key==='Carbon Steel'?'CS':key==='Austenitic Stainless Steel 18 Cr 8 Ni'?'SS':null;
  let referenceFamily=null,issue=null;
  if(sourceFamily&&!['CS','SS'].includes(sourceFamily)) issue='Unsupported source material family '+sourceFamily+'; no CS/SS substitution.';
  else if(sourceFamily&&namedFamily&&sourceFamily!==namedFamily) issue='Conflicting source material family and grade; review the selected record.';
  else if(sourceFamily&&grade&&!namedFamily) issue='Source grade '+grade+' has no verified CS/SS identity mapping; review material.';
  else if(sourceFamily||namedFamily)referenceFamily=sourceFamily||namedFamily;
  else issue='Source material identity unresolved; no CS/SS substitution.';
  return {grade,sourceFamily,referenceFamily,issue};
}

export function spanHandoffMaterialIssue(input={}) {
  const source=input.handoffSource;
  if(!source)return ['CS','SS'].includes(input.material)?null:'Select a supported reference material family.';
  // Recheck older saved handoffs; legacy receipts omitted family but retained raw grade.
  const identity=pipeHandoffMaterial({material:source.materialGrade??source.material,materialFamily:source.materialFamily});
  if(identity.issue)return identity.issue+' Reset to Catalog to detach the source before defining another material.';
  if(input.material!==identity.referenceFamily)return 'Material reference family differs from the bound PipeSpec record; restore the source family or detach the record.';
  if(identity.grade&&identity.grade!==identity.sourceFamily&&clean(input.materialGrade)!==identity.grade)return 'Material grade differs from the bound PipeSpec record; restore the source grade or detach the record.';
  return null;
}
