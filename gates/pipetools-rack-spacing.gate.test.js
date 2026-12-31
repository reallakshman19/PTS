import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { renderSectionSvg } from '../pipetools/js/sectionDesigner/sectionSvg.js';
import { buildRackProjectGeometry, resolveRackLineInput, solveRackProjectKernel } from '../src/engine/rack/rackProject.js';

import { solveRackLayoutKernel } from '../src/engine/rack/rackLayout.js';
import { solvePipeRackKernel } from '../src/engine/rack/loopOrder.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const assets = { pipeRows: read('data/normalized/pipes.json').rows, flangeRows: read('data/normalized/flanges.json').rows };
const fixture = read('fixtures/negative/pipetools-rack-spacing.json');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `Expected ${expected}, received ${actual}`);

const pipeRadii = (273 + 219.1) / 2;
const flangeRadii = (406.4 + 342.9) / 2;
const thermal = 0.91 * 25.4 * 0.15;
const standard = pipeRadii + 406.4 / 2 + 75 + 25 + thermal;
const envelope = flangeRadii + 75 + thermal;

function sample(spacingMethod, linePatch = {}, rackPatch = {}) {
  const rack = createInitialSectionDesignerState('mixed3TierSupported', 'auto');
  const lines = rack.lines.map(line => line.id === 'L1' ? { ...line, ...linePatch } : line);
  const structuralSettings = { ...rack.structuralSettings, spacingMethod, ...rackPatch };
  const { layout, geometries } = buildRackProjectGeometry({ ...rack, lines, structuralSettings }, assets);
  return { layout, geometries, pair: layout.spacingBreakdowns.find(p => [p.leftId, p.rightId].sort().join(' ') === 'L1 L2') };
}

test('rack spacing tracks flange stagger, insulation, guide clearance and thermal allowance by mode', () => {
  const base = sample('standard').pair;
  near(base.distanceMm, 900);
  near(base.physicalGap, pipeRadii);
  near(base.flangeAllowance, 406.4 / 2);
  near(base.bowing, thermal);
  near(base.bracketAllowanceMm, 25);
  near(base.spacing, standard);
  near(sample('standard', { stagger: false }).pair.spacing, standard + 342.9 / 2);
  near(sample('standard', { hasFlange: false }).pair.spacing, standard - (406.4 - 342.9) / 2);
  near(sample('envelope').pair.spacing, envelope);
  near(sample('envelope', { stagger: false }).pair.spacing, envelope);
  near(sample('standard', { insulationThk: 25 }).pair.spacing, standard + 25);
  near(sample('envelope', { insulationThk: 25 }).pair.spacing, envelope);
  near(sample('envelope', { insulationThk: 100 }).pair.spacing, envelope + (273 - 406.4) / 2 + 100);
  for (const mode of ['standard', 'envelope']) {
    const baseline = sample(mode).pair.spacing;
    near(sample(mode, { guide_mm: 200 }).pair.spacing, baseline + 50);
    const blank = sample(mode, { guide_mm: null }, { rackSpacingMargin: 0 }).pair;
    const zero = sample(mode, { guide_mm: 0 }, { rackSpacingMargin: 0 }).pair;
    near(blank.guideWidth, 50);
    near(zero.guideWidth, 25);
    near(blank.spacing - zero.spacing, 25);
    near(sample(mode, {}, { bowingMultiplier: null }).pair.spacing, baseline);
    near(sample(mode, {}, { bowingMultiplier: 0 }).pair.spacing, baseline - thermal);
  }
});

test('invalid allowances stay flagged and blank dimensions remain distinguishable from zero', () => {
  for (const mode of ['standard', 'envelope']) {
    const baseline = sample(mode);
    const { negative, incomplete } = fixture;
    const invalid = sample(mode, negative.line, negative.rack);
    assert.equal(invalid.layout.status, 'NOT_QUALIFIED');
    assert.deepEqual(invalid.layout.diagnostics.filter(d => d.severity === 'ERROR').map(d => d.code).sort(), negative.errors.toSorted());
    near(invalid.pair.spacing, baseline.pair.spacing);
    const missing = sample(mode, incomplete.line);
    assert.equal(missing.layout.status, 'NOT_QUALIFIED');
    for (const code of incomplete.diagnostics) assert.ok(missing.layout.diagnostics.some(d => d.code === code && d.lineId === 'L1'));
    assert.equal(missing.geometries.L1.segments[0].meta.insulationMm, null);
    assert.equal(baseline.geometries.L1.segments[0].meta.insulationMm, 0);
  }
});

test('only actual insulation draws a ring and bare pipe touches the beam even while selected', () => {
  const draw = insulationThk => {
    const { layout } = sample('standard', { insulationThk });
    return renderSectionSvg({ ...layout, layout: layout.layout.filter(line => line.id === 'L1') }, {}, { selectedLineId: 'L1' });
  };
  const bare = draw(0);
  assert.match(bare, /data-pipe-shoe-height-mm="0" data-pipe-insulation-mm="0" data-pipe-bottom-mm="4600"/);
  assert.match(bare, /data-section-flange-od-mm="406.4"/);
  assert.doesNotMatch(bare, /<circle[^>]*(?:stroke-dasharray|data-section-insulation)/);
  const insulated = draw(25);
  assert.match(insulated, /data-pipe-shoe-height-mm="100" data-pipe-insulation-mm="25" data-pipe-bottom-mm="4700"/);
  assert.match(insulated, /<circle[^>]* r="161.5"[^>]*data-section-insulation/);
});

const identityCases = read('fixtures/negative/pipetools-rack-identity.json');
test('SD-01/02: invalid rack imports retain owner geometry and report typed errors', () => {
  const original = createInitialSectionDesignerState('mixed3TierSupported','auto');
  for(const {name,line,patch,code} of identityCases){
    const snapshot=structuredClone(original);
    Object.assign(snapshot.lines[line],patch);
    const actual=reduceSectionDesignerState(original,{type:'IMPORT_SNAPSHOT',snapshot});
    assert.equal(actual.importReview.status,'REJECTED',name);
    assert.ok(actual.importReview.diagnostics.some(d=>d.code===code),name);
    for(const key of ['lines','globalSettings','structuralSettings','selectedLineId','loopResults'])assert.equal(actual[key],original[key],name);
  }
  const drag=reduceSectionDesignerState(original,{type:'SET_PIPE_MANUAL_POSITION',id:'L1',x_mm:'garbage'});
  assert.equal(drag.lines,original.lines);
  const malformed=reduceSectionDesignerState(original,{type:'IMPORT_SNAPSHOT',snapshot:{lines:[null]}});
  assert.equal(malformed.importReview.status,'REJECTED');
});
test('SD-01/02: both layout modes, loop result and direct linked handoff refuse invalid source IDs or positions', () => {
  for(const {name,line,patch,code} of identityCases)for(const spacingMethod of ['standard','envelope']){
    const p=createInitialSectionDesignerState('mixed3TierSupported','auto');
    Object.assign(p.lines[line],patch);
    p.structuralSettings.spacingMethod=spacingMethod;
    const layout=solveRackLayoutKernel(p.lines,p.globalSettings,p.structuralSettings,assets);
    assert.equal(layout.status,'NOT_QUALIFIED',name);
    assert.ok(layout.diagnostics.some(d=>d.code===code),name);
    assert.deepEqual(layout.layout,[],name);
    assert.equal(layout.width_mm,null,name);
    const project=buildRackProjectGeometry(p,assets);
    assert.equal(project.invalid,true,name);
    assert.deepEqual(project.geometries,{},name);
    const link=resolveRackLineInput(p,assets);
    assert.equal(link.geometry,null,name);
    assert.ok(link.error,name);
    const solver=solveRackProjectKernel(p,assets);
    assert.equal(solver.status,'UNDEFINED',name);
    assert.deepEqual(solver.results.frameResults,{},name);
    const loops=solvePipeRackKernel(p.lines,p.globalSettings,'GUIDED_CANTILEVER',{},assets);
    assert.equal(loops.status,'NOT_QUALIFIED',name);
    assert.equal(loops.lines.length,0,name);
  }
});
test('SD-01/02: intact snapshot and explicit zero/negative/numeric-string/blank auto coordinates remain valid', () => {
  const original=createInitialSectionDesignerState('mixed3TierSupported','auto');
  const valid=reduceSectionDesignerState(original,{type:'IMPORT_SNAPSHOT',snapshot:{...original,inputSchema:'rack-project-input/v1'}});
  assert.deepEqual(valid.lines,original.lines);
  assert.deepEqual(valid.globalSettings,original.globalSettings);
  assert.deepEqual(valid.structuralSettings,original.structuralSettings);
  for(const spacingMethod of ['standard','envelope'])for(const input of [null,'', '  ', 0,-450,'-450',1e2,'1e2']){
    const p=structuredClone(original);p.lines[0].spacing_override=input;
    p.structuralSettings.spacingMethod=spacingMethod;
    const actual=solveRackLayoutKernel(p.lines,p.globalSettings,p.structuralSettings,assets);
    assert.ok(!actual.diagnostics.some(d=>d.code==='RACK_FIXED_POSITION_INVALID'));
    const row=actual.layout.find(r=>r.id===p.lines[0].id);
    assert.ok(Number.isFinite(row.x_mm));
    if(input==null||typeof input==='string'&&!input.trim())assert.equal(Boolean(row.manualPosition),false);
    else assert.equal(row.x_mm,Number(input));
  }
});

const crossTierFixture=read('fixtures/negative/pipetools-rack-cross-tier.json');
test('SD-03: schematic cross-tier Y/Z clearance agrees with independent circle arithmetic and whole-rack static geometry',()=>{
  const f=crossTierFixture.coincident;
  for(const mode of ['standard','envelope']){
    const project=createInitialSectionDesignerState('mixed3TierSupported','auto');
    project.structuralSettings.spacingMethod=mode;
    const normal=buildRackProjectGeometry(project,assets).layout;
    assert.ok(normal.crossTierClearances.every(p=>p.status==='SCREEN_CLEAR'));
    const sameTier=normal.spacingBreakdowns;
    project.structuralSettings.tierElevations_mm[3]=f.tier3Mm;project.lines[2].spacing_override=f.line3Ymm;
    const clash=buildRackProjectGeometry(project,assets).layout;
    const pair=clash.crossTierClearances.find(p=>p.lineIds.join(' ')===f.pair.join(' '));
    assert.equal(clash.status,'NOT_QUALIFIED');assert.equal(pair.status,'NOT_QUALIFIED');
    near(pair.clearanceMm,Math.hypot(0,(273-168.3)/2)-(273+168.3)/2);
    near(pair.clearanceMm,f.expectedClearanceMm);
    assert.ok(clash.diagnostics.some(d=>d.code===f.code&&d.lineIds.join(' ')===f.pair.join(' ')));
    assert.deepEqual(clash.spacingBreakdowns,sameTier,'same-tier rules remain unchanged');
    const full=solveRackProjectKernel(project,assets);
    near(full.results.clearancePairs.find(p=>p.a==='L1'&&p.b==='L3').states.static.clearanceMm,f.expectedClearanceMm);
    assert.notEqual(full.status,'CALCULATED');
    assert.match(renderSectionSvg(clash,project.structuralSettings),/data-cross-tier-pair-alert="L1 L3"/);
    project.lines[2].spacing_override=crossTierFixture.flangeOnly.line3Ymm;
    const flange=buildRackProjectGeometry(project,assets).layout;
    const potential=flange.crossTierClearances.find(p=>p.lineIds.join(' ')==='L1 L3');
    assert.equal(potential.status,'ENVELOPE_REVIEW_REQUIRED');assert.ok(potential.clearanceMm>potential.requiredClearanceMm);
    assert.ok(flange.diagnostics.some(d=>d.code===crossTierFixture.flangeOnly.code&&d.severity==='WARNING'));
    assert.equal(flange.status,'NOT_QUALIFIED');
    project.structuralSettings.tierElevations_mm[3]=10600;project.lines[2].insulationThk=null;
    const incomplete=buildRackProjectGeometry(project,assets).layout;
    assert.equal(incomplete.crossTierClearances.find(p=>p.lineIds.join(' ')==='L1 L3').status,'INPUT_REVIEW_REQUIRED');
    assert.equal(incomplete.status,'NOT_QUALIFIED');
    project.lines[2].physicalRoute={}; // A route with unknown physical data cannot be qualified by schematic coordinates.
    const authored=solveRackLayoutKernel(project.lines,project.globalSettings,project.structuralSettings,assets);
    assert.equal(authored.crossTierClearances.find(p=>p.lineIds.join(' ')==='L1 L3').status,'ROUTE_REVIEW_REQUIRED');
  }
});

test('SD-04: envelope reserve is a separate measurable interval; single and multiple lines, fixed Y and minimum width',()=>{
  const f=crossTierFixture.singleReserve;
  for(const [i,pct] of f.percentages.entries()){
    const project=createInitialSectionDesignerState('default','auto');
    Object.assign(project.structuralSettings,{numTiers:1,spacingMethod:'envelope',futureSpacePct:pct});
    project.lines[0].flangeOdMm=f.flangeOdMm;
    const l=buildRackProjectGeometry(project,assets).layout,slots=l.layout.filter(x=>x.isFutureSlot);
    assert.equal(l.summary.futureSlotCount,pct?1:0);assert.equal(slots.length,pct?1:0);
    near(l.width_mm,f.columnWidthMm[i]);
    if(pct){const slot=slots[0],pipe=l.layout.find(x=>!x.isFutureSlot);near(slot.gapWidth_mm,f.envelopeGapMm[i]);
      near(slot.x_mm-slot.gapWidth_mm/2,pipe.x_mm+f.flangeOdMm/2);
      assert.match(renderSectionSvg(l,project.structuralSettings),new RegExp('data-future-reserve-mm="'+f.envelopeGapMm[i]+'"'));
    }
  }
  const tiny=createInitialSectionDesignerState('default','auto');Object.assign(tiny.structuralSettings,{numTiers:1,spacingMethod:'standard',futureSpacePct:0.01});
  const rounded=buildRackProjectGeometry(tiny,assets).layout;assert.equal(rounded.summary.futureSlotCount,0);
  assert.ok(rounded.diagnostics.some(d=>d.code==='RACK_FUTURE_RESERVE_ROUNDED_ZERO'));
  const multi=createInitialSectionDesignerState('mixed3TierSupported','auto');
  Object.assign(multi.structuralSettings,{spacingMethod:'envelope',futureSpacePct:20});
  const baseline=buildRackProjectGeometry(multi,assets).layout;
  for(const line of multi.lines)assert.equal(baseline.layout.find(x=>x.id===line.id).x_mm,line.spacing_override);
  assert.equal(baseline.summary.futureSlotCount,3,'two occupied reserves plus existing empty-tier reserve');
  multi.lines.forEach(line=>{line.spacing_override=null;});multi.structuralSettings.futureSpacePct=0;
  const noReserve=buildRackProjectGeometry(multi,assets).layout;
  const t1=noReserve.layout.filter(x=>x.tier===1),occupied=Math.max(...t1.map(x=>x.x_mm+x.flangeOdMmResolved/2))-Math.min(...t1.map(x=>x.x_mm-x.flangeOdMmResolved/2));
  multi.structuralSettings.futureSpacePct=80;
  const auto=buildRackProjectGeometry(multi,assets).layout,slot=auto.layout.find(x=>x.id==='FUTURE_1');
  near(slot.gapWidth_mm,occupied*.8);
  for(const pipe of auto.layout.filter(x=>x.tier===1&&!x.isFutureSlot))assert.ok(Math.abs(pipe.x_mm-slot.x_mm)+1e-6>=pipe.flangeOdMmResolved/2+slot.gapWidth_mm/2);
});

test('SD-06: negative elevation is a signed coordinate with a drawing datum warning, not an arbitrary rejection',()=>{
  const f=crossTierFixture.relativeDatum;
  for(const mode of ['standard','envelope']){
    const p=createInitialSectionDesignerState('mixed3TierSupported','auto');p.structuralSettings.spacingMethod=mode;
    p.structuralSettings.tierElevations_mm[1]=f.tier1Mm;
    const result=buildRackProjectGeometry(p,assets).layout;
    assert.notEqual(result.status,'NOT_QUALIFIED');
    assert.ok(result.diagnostics.some(d=>d.code===f.code&&d.severity==='WARNING'&&d.tier===1));
    assert.equal(result.layout.find(x=>x.id==='L1').y_mm,f.tier1Mm);
    assert.match(renderSectionSvg(result,p.structuralSettings),/data-tier-beam-top-mm="-100"/);
  }
});

test('T3 imported rack no longer claims unrelated active template; blank template permits authored creation',()=>{
  const previous=createInitialSectionDesignerState('sixLine','auto');
  const blank=reduceSectionDesignerState(previous,{type:'LOAD_PRESET',presetKey:'blank'});
  assert.equal(blank.lines.length,0);
  assert.equal(blank.selectedLineId,null);
  const made=reduceSectionDesignerState(blank,{type:'ADD_LINE'});
  assert.equal(made.lines.length,1);
  assert.equal(made.lines[0].id,'L1');
  const snapshot={inputSchema:'rack-project-input/v1',globalSettings:made.globalSettings,structuralSettings:made.structuralSettings,lines:made.lines};
  const restored=reduceSectionDesignerState(previous,{type:'IMPORT_SNAPSHOT',snapshot});
  assert.equal(restored.presetKey,'imported');
  assert.equal(restored.editingLineId,null);
  assert.deepEqual(restored.lines,made.lines);
  const reset=reduceSectionDesignerState(restored,{type:'LOAD_PRESET',presetKey:'sixLine'});
  assert.equal(reset.lines.length,6);
});
