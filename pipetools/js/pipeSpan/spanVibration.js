import {distributedLoadCoverage,withLoadCoverage} from './loadCoverage.js';
import {geometryAt,fitStationPositions} from './sectionRecovery.js';
import {analyzeModalConvergence} from './modalConvergence.js';
import {calculateFIT,FIT_SOURCE} from './fitScreening.js';
import {resolveFitZones,zoneClass,resolveFitFlow,resolveFitFrequency,intersectFitSections,summarizeFitRows,fitReviewSignature,fitClassificationReview} from './fitAssessment.js';
export function analyzeSpanVibration(input,a){
 const caseName=input.gravityCase??'OPERATING',settings=input.fitCases?.[caseName]??{},mesh=Object.hasOwn(input,'frequencyElementsPerSpan')?input.frequencyElementsPerSpan:12;
 const tolerance=Object.hasOwn(input,'frequencyMeshTolerancePct')?input.frequencyMeshTolerancePct:.2;
 const frequency=analyzeModalConvergence(a.model,a.result,mesh==null||mesh===''?NaN:Number(mesh),tolerance==null?null:Number(tolerance));
 const sections=a.result.status==='CALCULATED'?a.model.sections:[];
 const zones=resolveFitZones(a.model,a.result,settings),flow=resolveFitFlow(settings,sections);
 const warnings=[...flow.warnings];
 const review=fitClassificationReview(settings,fitReviewSignature(caseName,settings,a.model,a.result));
 if(zones.length)warnings.push('FIT support screening uses gravity-plane restraint information; confirm lateral restraint and applicability.');
 const f=resolveFitFrequency(settings,frequency,zones);
 const rows=intersectFitSections(sections,zones).flatMap(({section:s,zone:z,startMm,endMm})=>fitStationPositions(s,startMm,endMm,z.assessmentSpanM).map(stationMm=>{
   const geometry=geometryAt(s,stationMm),support=zoneClass(z,geometry,settings),structuralDensity=s.calculation.engineering.fluidDensityKgM3;
   const result=calculateFIT({...flow.settings,odMm:geometry.odMm,wallMm:geometry.wallMm,spanM:z.assessmentSpanM,
     densityKgM3:structuralDensity,supportClass:support.category,frequencyHz:f.value});
   const explicitClass=!!settings.supportClass&&settings.supportClass!=='AUTO',conflict=explicitClass&&support.category!==support.automatic;
   const automatic=conflict?calculateFIT({...flow.settings,odMm:geometry.odMm,wallMm:geometry.wallMm,spanM:z.assessmentSpanM,densityKgM3:structuralDensity,supportClass:support.automatic,frequencyHz:f.value}):result;
   const classificationStatus=conflict?(review.reviewed?'REVIEWED':'REVIEW_REQUIRED'):'NOT_REQUIRED';
   const localWarnings=[...support.warnings,...result.warnings.filter(w=>explicitClass||!w.startsWith('Entered support category differs'))];
   if(conflict&&!review.reviewed)localWarnings.push('HOLD: Entered FIT class conflicts with automatic gravity-plane class. Review physical support evidence before using this LOF for optimization.');
   if(conflict)localWarnings.push(...automatic.warnings.filter(w=>!w.startsWith('Entered support category differs')).map(w=>'Automatic basis: '+w));
   if(f.warning)localWarnings.push(f.warning);
   if(settings.phase==='MULTIPHASE'&&Number.isFinite(flow.mixtureDensity)&&Number.isFinite(structuralDensity)&&Math.abs(flow.mixtureDensity-structuralDensity)>1e-9*Math.max(1,structuralDensity))
     localWarnings.push('Homogeneous FIT density differs from structural in-situ density; both bases retained. Review hold-up or adopt homogeneous density in structural inputs.');
   return {...result,odMm:geometry.odMm,wallMm:geometry.wallMm,stationMm,stationBasis:s.kind==='REDUCER'?'TAPER_SAMPLE':'UNIFORM_SECTION',spanM:z.assessmentSpanM,category:support.category,sectionId:s.id,physicalUid:s.physicalUid??null,zoneId:z.id,startMm,endMm,assessment:z,flowBasis:flow.basis,
     referenceM:flow.referenceM??null,referenceSectionId:flow.referenceSectionId??null,
     structuralDensityKgM3:structuralDensity,frequencyBasis:f.basis,frequencySource:f.source,
     automaticCategory:support.automatic,enteredCategory:explicitClass?support.category:null,classificationProvisional:support.provisional,classificationStatus,automaticStatus:automatic.status,automaticLof:automatic.lof??null,automaticRefinedLof:automatic.refinedLof??null,automaticAppliedLof:automatic.status==='CALCULATED'?(automatic.refinedLof??automatic.lof):null,warnings:localWarnings};
 }));
 if(sections.some(s=>s.kind==='REDUCER'))warnings.push('Reducer FIT uses nominal straight-pipe correlation sampled at endpoints, interior and applicability transitions; no local reducer turbulence prediction.');
 for(const row of rows){row.appliedLof=row.status==='CALCULATED'?(row.refinedLof??row.lof):null;row.appliedLofBasis=row.status==='CALCULATED'?(Number.isFinite(row.refinedLof)?'ADVANCED':'STANDARD'):null;}
 const conflicts=rows.filter(x=>x.classificationStatus!=='NOT_REQUIRED'),unreviewed=conflicts.filter(x=>x.classificationStatus==='REVIEW_REQUIRED');
 const max=xs=>{const known=xs.filter(Number.isFinite);return known.length?Math.max(...known):null;};
 const summary=summarizeFitRows(rows);
 const fit={...summary,source:FIT_SOURCE,rows,zones,classificationReview:{status:unreviewed.length?'REVIEW_REQUIRED':conflicts.length?'REVIEWED':'NOT_REQUIRED',conflictRows:conflicts.length,reviewedRows:conflicts.length-unreviewed.length,unreviewedRows:unreviewed.length,automaticAppliedLof:max(rows.map(x=>x.automaticAppliedLof)),enteredAppliedLof:summary.governingApplied?.appliedLof??null,automaticCalculatedRows:rows.filter(x=>x.automaticStatus==='CALCULATED').length,evidence:review.evidence,reviewSignature:review.reviewed?review.signature:null},
   flow:{basis:flow.basis,referenceM:flow.referenceM??null,massFlowKgHr:flow.settings.massFlowKgHr??null,mixtureDensityKgM3:flow.mixtureDensity??null},
   warnings:[...new Set([...warnings,...rows.flatMap(x=>x.warnings)])]};
 if(!rows.length)fit.warnings.push('No resolved physical section for FIT.');
 const loadCoverage=distributedLoadCoverage(a.model);
 if(loadCoverage.status==='PARTIAL'){frequency.status=withLoadCoverage(frequency.status,a.model);fit.status=withLoadCoverage(fit.status,a.model);const notice='Partial distributed-load coverage: frequency/contact and FIT support basis may change when omitted inputs are resolved.';frequency.warnings.push(notice);fit.warnings.push(notice);}
 return {caseName,frequency,fit,loadCoverage};
}
