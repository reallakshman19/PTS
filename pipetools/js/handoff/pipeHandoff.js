import { pipeHandoffMaterial } from './pipeHandoffMaterial.js';
import { resolveComponentMass } from '../../../src/engine/props/componentMass.js';
import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';
import { listPipeSpanRows } from '../pipeSpan/calculate.js';

const BUNDLE_NPS_BY_VALUE = new Map([
  [0.5, '½'], [0.75, '¾'], [1.25, '1¼'], [1.5, '1½'], [2.5, '2½'], [3.5, '3½'],
]);

const SPAN_SCHED_MAP = new Map([
  ['40', 'Sch 40'], ['40S', '40S'], ['SCH 40', 'Sch 40'], ['SCH40', 'Sch 40'],
  ['80', 'Sch 80'], ['80S', '80S'], ['SCH 80', 'Sch 80'], ['SCH80', 'Sch 80'],
  ['STD', 'STD'], ['XS', 'XS'], ['10S', '10S'],
]);

export function parsePipeNpsValue(raw) {
  const text = String(raw ?? '').replace(/^0\+/, '').replaceAll('+', ' ').replace(/["']/g, '').trim();
  if (!text) return NaN;
  const direct = Number(text);
  if (Number.isFinite(direct)) return direct;
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(text);
  if (mixed && Number(mixed[3])) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(text);
  if (frac && Number(frac[2])) return Number(frac[1]) / Number(frac[2]);
  return NaN;
}

export function normalizePipeHandoff(row) {
  if (!row || typeof row !== 'object') return fail('Select a valid PIPE row before sending.');
  const component = String(row.componentType ?? row.component ?? '').trim().toUpperCase();
  if (component !== 'PIPE') return fail(`Only PIPE rows can be sent to calculators (got ${component || 'UNKNOWN'}).`);

  const npsNum = parsePipeNpsValue(row.nps);
  const odMm = numericDim(row.odMm ?? row.dimensions?.odMm);
  const wallMm = numericDim(row.wallMm ?? row.thicknessMm ?? row.dimensions?.wallMm ?? row.dimensions?.thicknessMm);
  if (!Number.isFinite(npsNum) || npsNum <= 0) return fail('Selected PIPE row has missing or invalid NPS.');
  if (!Number.isFinite(odMm) || odMm <= 0) return fail('Selected PIPE row has unavailable OD (null is never coerced to 0).');
  if (!Number.isFinite(wallMm) || wallMm <= 0) return fail('Selected PIPE row has unavailable wall thickness.');
  if (wallMm * 2 >= odMm) return fail('Selected PIPE row wall thickness exceeds pipe radius.');

  const scheduleRaw = String(row.schedule ?? row.scheduleOrRating ?? '').trim();
  const materialRaw = String(row.material ?? row.materialFamily ?? '').trim();
  const identity=pipeHandoffMaterial(row);
  const material=identity.referenceFamily;
  // Only a specifically identified source value can be retained as source insulation.
  const rawInsulation=row.insulationMm??row.dimensions?.insulationMm;
  const basis=rawInsulation?.basis??row.valueBasis?.insulationMm;
  const sourceInsulation= numericDim(rawInsulation);
  const sourceInsulationMm=basis==='SOURCE_VALUE'&&Number.isFinite(sourceInsulation)&&sourceInsulation>=0?sourceInsulation:null;

  const dry=resolveComponentMass({id:'handoff',type:'PIPE',diameter:odMm,thickness:wallMm,meta:{catalogRowId:row.id}},[row]);
  return {
    ok: true,
    dryWeightKgPerM:dry.massKgPerM??null,
    sourceId: String(row.id ?? `PIPE|NPS${npsNum}|${scheduleRaw || 'STD'}`),
    npsRaw: String(row.nps ?? npsNum),
    npsNum,
    dn: numericDim(row.dn),
    scheduleRaw: scheduleRaw || 'STD',
    odMm,
    wallMm,
    sourceInsulationMm, material, materialRaw, materialIdentity:identity, standard:row.standard??null, source:row.source??null, sourceRow:row.sourceRow??null,
  };
}

export function toPipeSpanHandoff(row) {
  const base = normalizePipeHandoff(row);
  if (!base.ok) return base;

  const spanSched = mapScheduleToPipeSpan(base.scheduleRaw);
  const catalogRows = listPipeSpanRows();
  const exactRow = catalogRows.find(item => Number(item.nps)===base.npsNum && item.schedule===spanSched && item.odMm===base.odMm && item.thicknessMm===base.wallMm) || null;


  return {
    ok: true,
    target: 'Pipe Span',
    sourceId: base.sourceId,
    exactCatalogMatch: Boolean(exactRow),
    spanPatch: {
      nps: base.npsNum,
      schedule: spanSched,
      material: base.material ?? 'UNSPECIFIED',
      geometrySource:'DB',
      materialGrade:base.materialIdentity.grade,
      materialCurveKey:'FAMILY', materialFamilyApproximate:!base.material, materialPropertySource:'',
      materialSnapshotAudit:null,
      customRow: {
        nps: base.npsNum,
        schedule: spanSched,
        odMm: base.odMm,
        thicknessMm: base.wallMm,
        insulationMm: base.sourceInsulationMm,
        sourceId: base.sourceId,
      },
      handoffSource: {
        id: base.sourceId,
        nps: base.npsNum,
        schedule: base.scheduleRaw,
        odMm: base.odMm,
        wallMm: base.wallMm,
        sourceInsulationMm:base.sourceInsulationMm,insulationSourceBasis:base.sourceInsulationMm===null?'NOT_STATED':'SOURCE_VALUE',dryWeightKgPerM:base.dryWeightKgPerM,exactMatch: Boolean(exactRow), material:base.materialRaw, materialGrade:base.materialIdentity.grade,materialFamily:base.materialIdentity.sourceFamily,referenceFamily:base.material,materialIssue:base.materialIdentity.issue, standard:base.standard,source:base.source,sourceRow:base.sourceRow,
      },
    },
  };
}

export function toBundleHandoff(row) {
  const base = normalizePipeHandoff(row);
  if (!base.ok) return base;

  const npsKey = BUNDLE_NPS_BY_VALUE.get(base.npsNum) ?? String(base.npsNum);
  const entry = SPL2_DB.pipe_schedules[npsKey];
  const schKey = matchBundleSchedule(entry?.schedules, base.scheduleRaw) ?? base.scheduleRaw;


  return {
    ok: true,
    target: '2D Bundle Calc',
    sourceId: base.sourceId,
    bundlePatch: {
      nps: npsKey,
      schedule: schKey,
      material: base.materialRaw || null, materialRaw:base.materialRaw, sourceSchedule:base.scheduleRaw, standard:base.standard,source:base.source,sourceRow:base.sourceRow,
      odMm: base.odMm,
      wallMm: base.wallMm,
      dryWeightKgPerM:base.dryWeightKgPerM,sectionBasis:'SELECTED_DB_RECORD',
    },
  };
}

function mapScheduleToPipeSpan(raw) {
  const upper = String(raw ?? '').trim().toUpperCase();
  return SPAN_SCHED_MAP.get(upper) || String(raw ?? '').trim() || 'Sch 40';
}

function matchBundleSchedule(schedules = {}, raw) {
  const keys = Object.keys(schedules);
  if (!keys.length) return null;
  const upper = String(raw ?? '').trim().toUpperCase().replace(/^SCH\s*/, '');
  const candidates = [upper, `${upper}.0`].filter(Boolean);
  for (const candidate of candidates) {
    const found = keys.find((k) => k.toUpperCase() === candidate);
    if (found) return found;
  }
  return null;
}

function numericDim(value) {
  if (value === null || value === undefined || value === '') return NaN;
  const raw = typeof value === 'object' && 'value' in value ? value.value : value;
  if (raw === null || raw === undefined || raw === '') return NaN;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

function fail(reason) {
  return { ok: false, reason };
}
