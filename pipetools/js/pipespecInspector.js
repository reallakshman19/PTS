import {traceMode,traceFull,traceMasked,tracePlaceholder} from './common/formulaTracePolicy.js';
import {teeSizeRoles} from './search/teeQuery.js';
import {catalogNominalSection,nominalSectionValues,nominalSectionFormula,sectionNumber} from './pipeSectionReceipt.js';
import { primaryDimensionFact, primaryWeightFact, formatFact } from './dimensionDisplay.js';
import { componentPropertyFacts } from './componentSpecFacts.js';
import { propertyTitle, displaySourceText, readPropertyPath } from './engineeringProperty.js';
import { reviewEngineeringData } from './db/engineeringDataReview.js';
import {searchHandoffIssue} from './search/search.js';
import { normalizePipeHandoff } from './handoff/pipeHandoff.js';
import { getPipeSpecSvgKey, toPipeSpecSvgRow } from './svg/pipeSpecSvgEngine.js';
import { copyIconButtonHtml, extractRawNumericValue } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function renderPipeSpecInspector(row, settings = {}, search=null) {
  if (!row) return '<p>Select a table row to preview SVG and source-backed values.</p>';
  const svgRow = toPipeSpecSvgRow(row);
  const svgKey = getPipeSpecSvgKey(row);
  return `${tabToolbar()}${handoffBar(row,search)}${detailMetadata(row, svgRow, svgKey, settings)}${jsonPanel(row)}`;
}

function tabToolbar() {
  return `<div class="inspector-toolbar" data-detail-toolbar="true">
    <div class="inspector-tabs" role="tablist" aria-label="Inspector views">
      <button class="inspector-tab active" type="button" data-detail-action="tab-details" data-tab-target="details">Details</button>
      <button class="inspector-tab" type="button" data-detail-action="tab-json" data-tab-target="json">JSON</button>
    </div>
    <button class="detail-icon-btn" type="button" data-detail-action="copy-json" title="Copy row JSON"><span>Copy JSON</span></button>
  </div><p class="detail-action-status" data-detail-status="true" role="status" aria-live="polite" hidden></p>`;
}

function handoffBar(row,search) {
  const component = String(row.componentType ?? row.component ?? '').toUpperCase();
  if (component !== 'PIPE') return '';
  const check = normalizePipeHandoff(row);
  const issue=searchHandoffIssue(search)||(!check.ok?check.reason:null);
  const attrs = issue ? `disabled title="${esc(issue)}"` : '';
  const note = check.ok ? `Send NPS ${check.npsRaw} (${check.odMm}×${check.wallMm} mm) · Material: ${check.materialRaw||'Unspecified'} · ${check.materialIdentity.issue??('QMS reference: '+check.material)} · Source insulation: ${check.sourceInsulationMm===null?'not stated':check.sourceInsulationMm+' mm'}; target project declaration retained.` : check.reason;
  return `<div class="handoff-bar" data-handoff-bar="true">
    <span>${esc(note)}${issue?'<br><strong>'+esc(issue)+'</strong>':''}</span>
    <div class="handoff-actions">
      <button class="detail-icon-btn primary-tool" type="button" data-handoff-target="pipe-span" ${attrs}>→ Pipe Support Span</button>
      <button class="detail-icon-btn" type="button" data-handoff-target="bundle" ${attrs}>→ Analysis (2D / 3D)</button>
    </div>
  </div>`;
}

function detailMetadata(row, svgRow, svgKey, settings) {
  const tee=teeSizeRoles(row);
  const facts=componentPropertyFacts(row), primary=primaryDimensionFact(row), mass=primaryWeightFact(row);
  const showPartial=row.dataStatus==='PARTIAL'||reviewEngineeringData(row).findings.some(f=>f.code==='UNRESOLVED_CONSTRUCTION');
  const active=facts.filter(f=>f.applicability!=='ALTERNATIVE'), alternative=facts.filter(f=>f.applicability==='ALTERNATIVE');
  return `<section class="detail-metadata details-grid" data-detail-metadata="true" data-inspector-panel="details">
    ${kv('Item', itemLabel(row))}
    ${kv('SVG Route', svgKey)}
    ${kv('End / Facing', `${row.endType ?? row.endConnection ?? svgRow.endType ?? '—'} ${row.facing ?? svgRow.facing ?? ''}`.trim())}
    ${tee?kv('Run / branch', 'Run NPS '+tee.run+' × Branch NPS '+tee.branch+' / Run DN '+(row.dn??'—')):kv('Size', row.sourceSeries?`${row.sourceSeries==='API6B'?'API nominal':'Source NB'} ${sizeText(row)}`:`NPS ${sizeText(row)} / DN ${row.dn ?? '—'}`)}
    ${row.sourceDesignation?kv('Source designation',row.sourceDesignation):''}
    ${row.pressureRating&&row.sourceSeries?kv('Source pressure',row.pressureRating):''}
    ${kv('Class', classText(row, svgRow))}
    ${kv('Primary Dim.', primary ? primary.label+' '+formatFact(primary) : '—', true, primary)}
    ${kv('Weight', formatFact(mass), true, mass)}
    ${kv('Source', shortSource(row.source??row.provenance?.source))}
    ${kv('Source row', row.sourceRowNumber??row.sourceRow??row.provenance?.sourceRowNumber??row.provenance?.sourceRow??'—')}
    ${kv('Status', row.dataStatus ?? row.provenance?.dataStatus ?? '—')}
    ${row.componentType==='SUPPORT'?kv('Engineering scope','PROJECT_DEFAULT only · conceptual dimensions, not manufacturer geometry or qualified capacity.'):''}
    ${settings.showSourceEngineeringStatus===true||showPartial?`<details class="detail-provenance" ${showPartial?'open':''}><summary>Source and engineering status</summary>${engineeringReviewRows(row)}${row.provenance?.notes?kv('Source note',row.provenance.notes):''}</details>`:''}
    ${(row.diagnostics??[]).filter(d=>d.code==='SOURCE_RECONCILIATION').map(d=>kv('Source warning',d.message)).join('')}
    ${facts.filter(f=>f.sourceIssue).map(f=>kv('Source issue',f.label+': '+f.sourceIssue+' (raw '+(f.sourceCell??'—')+')')).join('')}
    ${row.engineeringGeometry ? kv('Derived bore (mm)', row.engineeringGeometry.derivedBoreMm ?? 'Unavailable') + row.engineeringGeometry.warnings.map(w => kv('Engineering warning', w)).join('') : ''}
    ${kv('Standard', row.standard ?? svgRow.standard ?? '—')}
    ${factRows('Dimensions', active.filter(f=>f.category!=='weight'))}
    ${factRows('Weights', active.filter(f=>f.category==='weight'))}
    ${nominalSectionRows(row)}
    ${alternative.length?factRows('Alternative construction',alternative):''}
  </section>`;
}

function sizeText(row) { return [row.largeNps??row.nps??'—',row.smallNps].filter(v=>v!=null).map(v=>String(v).replace(/^0\+/,'').replaceAll('+',' ')).join(' × '); }

function jsonPanel(row) {
  return `<section class="detail-json-panel" data-detail-json="true" data-inspector-panel="json" hidden>
    <pre>${esc(displaySourceText(JSON.stringify(row, null, 2)))}</pre>
  </section>`;
}

function itemLabel(row) {
  const component = row.componentType ?? row.component ?? 'Component';
  const type = row.valveType ?? row.flangeType ?? row.fittingType ?? row.reducerType ?? row.oletType ?? row.subtype ?? row.supportKind ?? row.type ?? null;
  return type ? `${component} / ${type}` : String(component);
}

function classText(row, svgRow) {
  const rating = row.classRating ?? svgRow.classRating;
  return rating ? `CL ${String(rating).replace(/^CL\s*/i, '')}` : '—';
}

function factRows(title, facts) {
  if (!facts.length) return kv(title, 'No source-backed values in row');
  return `${sectionHeader(title)}${facts.map((fact) => kv(fact.label, fact.available?formatFact(fact):'Unavailable', fact.available, fact)).join('')}`;
}

function sectionHeader(title) {
  return `<div class="detail-row detail-section"><span>${esc(title)}</span><strong>Source row</strong></div>`;
}

function shortSource(source) {
  return source ? displaySourceText(String(source).split('/').pop()) : '—';
}

function kv(label, value, copyable = false, fact = null) {
  const clean = String(value ?? '');
  const shown = displaySourceText(clean);
  const copyBtn = copyable ? copyIconButtonHtml({ value: clean, rawValue: fact?.rawValue ?? extractRawNumericValue(clean), label, compact: true }) : '';
  return `<div class="detail-row"${fact?` data-fact-path="${esc(fact.path)}" title="${esc(propertyTitle(fact))}"`:``}><span>${esc(label)}</span><strong class="detail-value-wrap"><span class="detail-value-text">${esc(shown)}</span>${copyBtn}</strong></div>`;
}

function engineeringReviewRows(row){
 const {sourceStatus,runtimeStatus,groups,findings}=reviewEngineeringData(row);
 return kv('Source / runtime status',String(sourceStatus??'Unspecified')+' / '+String(runtimeStatus??'Unspecified'))+
  kv('Stored active/common facts',groups.source+' source · '+groups.other+' other basis · '+groups.unavailable+' unavailable')+
  kv('Alternative fields',groups.alternative+' available · '+groups.alternativeUnavailable+' unavailable')+
  (groups.notApplicable?kv('Explicit non-applicable fields',groups.notApplicable):'')+
  findings.map(f=>kv('Engineering review (advisory)',f.detail)).join('')+
  componentPropertyFacts(row).filter(f=>!f.available&&f.applicability!=='ALTERNATIVE'&&f.basis==='UNAVAILABLE').map(f=>kv('Unavailable source field',f.label+(f.sourceColumn?' · '+f.sourceColumn:''))).join('')+
  componentPropertyFacts(row).filter(f=>f.available&&Object.hasOwn(readPropertyPath(row,f.path)??{},'leftSourceCell')).map(f=>kv('Recovered source field',f.label+' · original left cell '+readPropertyPath(row,f.path).leftSourceCell+' · '+f.sourceColumn+' = '+formatFact(f))).join('');
}

function nominalSectionRows(row){
 if(String(row.componentType??row.component??'').toUpperCase()!=='PIPE')return '';
 const section=catalogNominalSection(row);
 if(!section)return kv('Derived nominal section','Unavailable: invalid or missing OD/wall.');
 const raw=componentPropertyFacts(row).find(f=>f.path==='momentOfInertiaSource');
 return '<div class="detail-row detail-section"><span>Derived nominal section</span><strong>Calculated from OD / wall</strong></div>'+
  '<div data-catalog-nominal-section="true">'+(raw?.available?kv(raw.label,formatFact(raw)):'')+nominalSectionValues(section).map(([label,value,unit])=>kv(label,sectionNumber(value)+' '+unit)).join('')+
  kv('Bending I (cm⁴)',sectionNumber(section.inertia/1e4)+' cm⁴')+
  kv('Basis','DERIVED_VALUE · nominal, no corrosion or mill tolerance. Raw source inertia is not used.')+(traceFull()?kv('Formula',nominalSectionFormula):traceMasked()?'<div class="detail-row" data-formula-trace-frame><span>Formula</span>'+tracePlaceholder()+'</div>':'')+'</div>';
}
