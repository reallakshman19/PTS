import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';
import { rackStationBenchmark, stationReference as expected } from './fixtures/rackStationBenchmark.mjs';

const { server, port } = await startStaticServer();
const origin = 'http://127.0.0.1:' + port;
const browser = await chromium.launch({headless:true,...(process.env.PIPETOOLS_BROWSER_PATH?{executablePath:process.env.PIPETOOLS_BROWSER_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
const page = await context.newPage();
page.setDefaultTimeout(15000);
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
const errors = [];
page.on('pageerror', error => errors.push(error.message));

const section = '#sd-section-svg', svgPlan = '#sd-loop-plan-svg';
const at = selector => page.locator(selector).first();
const click = async selector => {
  if (selector.startsWith('[data-sd-bottom-tab=') && !(await at(selector).isVisible())) await at('.sd-lower-panel > summary').click();
  return at(selector).click();
};
const near = (actual, value, tolerance = 0.005) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - value) < tolerance, `Expected ${value}, received ${actual}`);
const pair = rows => rows.find(r => (r.leftId ?? r.a) === 'L1' && (r.rightId ?? r.b) === 'L2');
async function field(selector, value, select = false) {
  const control = at(selector);
  if (await control.inputValue() === value) return;
  const previous = await control.elementHandle();
  if (select) await control.selectOption(value);
  else { await control.fill(value); await page.keyboard.press('Tab'); }
  await page.waitForFunction(element => !element.isConnected, previous);
  await previous.dispose();
}
async function waitNumber(selector, attribute, value) {
  await page.waitForFunction(({selector, attribute, value}) => {
    const actual = document.querySelector(selector)?.getAttribute(attribute);
    return actual != null && Math.abs(Number(actual) - value) < 0.005;
  }, { selector, attribute, value });
}
async function files() {
  if (await at('[data-sd-files]').getAttribute('open') === null) await click('[data-sd-files] > summary');
}
async function download(selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(selector)]);
  return readFile(await file.path(), 'utf8');
}
async function sectionJson() {
  await files();
  return JSON.parse(await download('[data-sd-action="export-json"]'));
}
async function restore(json) {
  await at('[data-sd-import]').setInputFiles({ name: 'rack-audit.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
}
async function checkRequired(value) {
  await waitNumber('[data-sd-spacing-pair="L1 L2"] [data-sd-spacing-required]', 'data-sd-spacing-required', value);
}
async function editHardware(id, flangeX, guideX) {
  const host = `[data-line-hardware="${id}"]`;
  if (!(await at(host).isVisible())) await click(`[data-sd-edit-toggle="${id}"]`);
  if (!(await at(`${host} [data-hardware-add="flange"]`).isVisible())) await click(`${host} [data-hardware-toggle]`);
  await click(`${host} [data-hardware-add="flange"]`);
  await field(`${host} [data-hardware-row="F1"] [data-hardware-field="stationMm"]`, String(flangeX));
  await field(`${host} [data-hardware-row="F1"] [data-hardware-field="lengthMm"]`, '100');
  await click(`${host} [data-hardware-add="guide"]`);
  for (const [key,value] of Object.entries({ stationMm: guideX, lengthMm: 100, widthMm: 600, heightMm: 150 })) {
    await field(`${host} [data-hardware-row="G2"] [data-hardware-field="${key}"]`, String(value));
  }
}

async function checkDrag() {
  await field('[data-sd-preset]','sixLine',true);
  await click('[data-sd-center-tab="section"]');
  await field('[data-rack-section-mode]','layout',true);
  for (const [id, value] of [['L2','1150'],['L1','-3500']]) {
    const selector = `[data-sd-line-field="${id}"][data-field="spacing_override"]`;
    if (!(await at(selector).isVisible())) await click(`[data-sd-edit-toggle="${id}"]`);
    await field(selector,value);
  }
  const l1 = at(`${section} [data-pipe-drag-id="L1"]`);
  await l1.scrollIntoViewIfNeeded();
  const { start, end, hit } = await l1.evaluate(el => {
    const matrix = el.ownerSVGElement.getScreenCTM(), y = -Number(el.dataset.pipeY);
    const point = x => { const p = new DOMPoint(x,y).matrixTransform(matrix); return { x: p.x,y: p.y }; };
    const start = point(+el.dataset.pipeX + 100), end = point(-5700 + 100);
    return { start,end,hit:document.elementFromPoint(start.x,start.y)?.closest('[data-pipe-drag-id]')?.dataset.pipeDragId };
  });
  assert.equal(hit,'L1');
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  await page.mouse.move(end.x,end.y,{steps:9});
  await waitNumber(`${section} [data-drag-width-mm]`,'data-drag-width-mm',expected.centeredRackWidthMm);
  await page.mouse.up();
  await waitNumber(`${section} [data-pipe-drag-id="L1"]`,'data-pipe-x',-5700);
  await waitNumber(`${section} [data-pipe-drag-id="L2"]`,'data-pipe-x',1150);
  await waitNumber(section,'data-section-width-mm',expected.centeredRackWidthMm);
  assert.deepEqual(await page.locator(`${section} [data-column-center-y-mm]`).evaluateAll(tags => tags.map(n => Number(n.dataset.columnCenterYMm))),[-6125,6125]);
  const result = await sectionJson();
  near(result.spacingCalculation.widthMm,expected.centeredRackWidthMm);
}

async function checkCrossTierAndReserve() {
  await page.setViewportSize({width:1366,height:768});
  for(const mode of ['standard','envelope']){
    await field('[data-sd-preset]','default',true);await field('[data-sd-preset]','mixed3TierSupported',true);
    await click('[data-sd-center-tab="section"]');
    if(await at('.sd-lower-panel').getAttribute('open')!==null)await click('.sd-lower-panel > summary');
    if(!(await at('[data-sd-struct="spacingMethod"]').isVisible()))await click('[data-sd-toggle="spacingRuleset"]');
    await field('[data-sd-struct="spacingMethod"]',mode,true);
    if(!(await at('[data-sd-tier-elev="3"]').isVisible()))await click('[data-sd-toggle="tierConfig"]');
    await field('[data-sd-tier-elev="3"]','4600');
    const transverse='[data-sd-line-field="L3"][data-field="spacing_override"]';
    if(!(await at(transverse).isVisible()))await click('[data-sd-edit-toggle="L3"]');
    await field(transverse,'-450');
    assert.equal(await at('.sd-toolbar .chip').innerText(),'NOT_QUALIFIED');
    assert.match(await at('.sd-layout-review-notice').innerText(),/-168.3 mm/);
    await at('[data-cross-tier-pair-alert="L1 L3"]').waitFor();
    assert.ok((await at(section).boundingBox()).height>=300);
    await click('.sd-layout-review-notice a');
    assert.match(await at('[data-sd-cross-tier-pair="L1 L3"]').innerText(),/-168.3 mm/);
    await click('[data-sd-center-tab="loopPlan"]');assert.equal(await at('.sd-toolbar .chip').innerText(),'NOT_QUALIFIED');
    await click('[data-sd-center-tab="section"]');await field('[data-sd-tier-elev="3"]','10600');await field(transverse,'0');await field('[data-sd-tier-elev="1"]','-100');
    assert.notEqual(await at('.sd-toolbar .chip').innerText(),'NOT_QUALIFIED');
    assert.match(await at('.sd-layout-review-notice').innerText(),/below drawing EL 0.000 m/);
    await field('[data-sd-preset]','default',true);
    if(!(await at('[data-sd-struct="spacingMethod"]').isVisible()))await click('[data-sd-toggle="spacingRuleset"]');
    await field('[data-sd-struct="spacingMethod"]',mode,true);
    if(!(await at('[data-sd-struct="numTiers"]').isVisible()))await click('[data-sd-toggle="tierConfig"]');
    await field('[data-sd-struct="numTiers"]','1');
    const flange='[data-sd-line-field="L1"][data-field="flangeOdMm"]';if(!(await at(flange).isVisible()))await click('[data-sd-edit-toggle="L1"]');
    await field(flange,'600');
    if(!(await at('[data-sd-struct="futureSpacePct"]').isVisible()))await click('[data-sd-toggle="misc"]');
    for(const [pct,gap,width] of mode==='envelope'?[[0,0,1200],[20,120,1200],[80,480,1280]]:[[0,0,1200],[20,350,1200],[80,1350,2200]]){
      await field('[data-sd-struct="futureSpacePct"]',String(pct));
      assert.equal(await page.locator('[data-future-reserve-mm]').count(),pct?1:0);
      near(+(await at(section).getAttribute('data-section-width-mm')),width);
      if(pct){near(+(await at('[data-future-reserve-mm]').getAttribute('data-future-reserve-mm')),gap);assert.match(await at('[data-minimap-reserve="1"]').textContent(),/future space/);}
    }
  }
  console.log('SD-03/04/06 actual UI: both modes cross-tier clash, signed datum, and 0/20/80% reserve passed.');
}

try {
  await page.goto(origin + '/pipetools/index.html?fresh=1');
  await click('[data-module="Settings"]');
  await page.locator('[data-formula-trace-mode]').selectOption('full');
  await click('[data-module="Section Designer"]');
  await field('[data-sd-preset]','mixed3TierSupported',true);
  await click('[data-sd-bottom-tab="spacing"]');
  await checkRequired(552.7171);
  await click('[data-sd-toggle="spacingRuleset"]');
  const bracket = '[data-spacing-rule="bracketMm"]';
  await field(bracket,'40');
  await checkRequired(567.7171);
  await field('[data-spacing-scope="spacingScope"]','tier',true);
  await field(bracket,'55');
  await checkRequired(582.7171);
  await field('[data-spacing-scope="spacingScope"]','pair',true);
  await field(bracket,'0');
  await checkRequired(527.7171);
  await field(bracket,'');
  await checkRequired(582.7171);
  await field('[data-spacing-scope="spacingScope"]','tier',true);
  await field(bracket,'');
  await checkRequired(567.7171);

  await editHardware('L1',5000,7500);
  await editHardware('L2',5120,8100);
  await click('[data-sd-center-tab="loopPlan"]');
  await at(`${svgPlan} [data-rack-hardware-id="F1"][data-rack-hardware-line="L2"]`).waitFor();
  assert.equal(await page.locator(`${svgPlan} [data-rack-hardware-kind]`).count(),4);
  await click('[data-sd-center-tab="section"]');
  await field('[data-rack-section-mode]','route',true);
  await field('[data-rack-section-station]','5');
  const flange = at(`${section} [data-rack-hardware-kind="flange"][data-rack-hardware-line="L1"]`);
  await flange.waitFor();
  near(+(await flange.getAttribute('r')),203.2);
  assert.equal(await page.locator(`${section} [data-rack-hardware-kind="flange"]`).count(),1);

  const saved = await sectionJson();
  near(pair(saved.spacingCalculation.pairs).spacing,567.7171);
  assert.equal(pair(saved.spacingCalculation.pairs).audit.rules.sources.bracketMm,'Project');
  assert.ok(saved.spacingCalculation.revisions.catalog);
  await files();
  assert.match(await download('[data-sd-action="export-md"]'), /Bracket allowance.*40.*Project/);
  await field('[data-spacing-scope="spacingScope"]','project',true);
  await field(bracket,'10');
  await checkRequired(537.7171);
  await restore(saved);
  await checkRequired(567.7171);
  assert.deepEqual((await sectionJson()).spacingCalculation.revisions,saved.spacingCalculation.revisions);

  const l2Hardware = '[data-line-hardware="L2"]';
  if (!(await at(l2Hardware).isVisible())) await click('[data-sd-edit-toggle="L2"]');
  // JSON restore closes the pipe editor but preserves the hardware disclosure preference.
  // Wait for the new editor before deciding whether to expand it; row visibility on the
  // preceding render can otherwise cause a click that closes an already-open disclosure.
  await at(l2Hardware).waitFor({state:'visible'});
  const hardwareToggle=at(`${l2Hardware} [data-hardware-toggle]`);
  if (await hardwareToggle.getAttribute('aria-expanded') !== 'true') await hardwareToggle.click();
  await at(`${l2Hardware} [data-hardware-row="F1"]`).waitFor({state:'visible'});
  await field(`${l2Hardware} [data-hardware-row="F1"] [data-hardware-field="stationMm"]`,'5000');
  await field(`${l2Hardware} [data-hardware-row="G2"] [data-hardware-field="stationMm"]`,'7500');
  await click('[data-sd-whole-rack]');
  const alignedResult = JSON.parse(await download('[data-rack-shared-export="json"]'));
  const aligned = pair(alignedResult.stationClearance.states.find(s => s.id === 'static').pairs);
  const gap = (p,kind) => p.comparisons.find(c => c.left.kind === kind && c.right.kind === kind).gapMm;
  near(gap(aligned,'flange'),expected.flangeAlignedMm);
  near(gap(aligned,'guide'),expected.guideAlignedMm);
  assert.match(await at('[data-rack-station-state="static"][data-rack-station-pair="L1 L2"]').innerText(),/Axial overlap/);
  await click('[data-bundle-open-rack-source]');
  const movement = rackStationBenchmark({movement:true});
  const fixture = { ...saved, structuralSettings: { ...movement.structuralSettings, spacingRules: {
    ...movement.structuralSettings.spacingRules, project: { bracketMm: 40 },
  } }, globalSettings: movement.globalSettings };
  await restore(fixture);
  await checkRequired(942.7171);
  await click('[data-sd-whole-rack]');
  const solved = JSON.parse(await download('[data-rack-shared-export="json"]'));
  await at('[data-rack-station-state="case:OFFSET"][data-rack-station-pair="L1 L2"]').waitFor();
  const statePair = id => pair(solved.stationClearance.states.find(state => state.id === id).pairs);
  const cold = statePair('static'), moved = statePair('case:OFFSET');
  near(gap(cold,'flange'),expected.flangeStaggeredMm);
  near(gap(cold,'guide'),expected.guideStaggeredMm);
  near(cold.minimumClearanceMm,expected.coldGoverningMm);
  near(gap(moved,'flange'),expected.flangeMovedMm);
  near(moved.minimumClearanceMm,expected.movedGoverningMm);
  near(moved.marginMm,expected.movedMarginMm);
  assert.match(await at('[data-rack-station-state="case:OFFSET"][data-rack-station-pair="L1 L2"]').innerText(),/Below limit/);
  assert.match(await at('[data-design-decision]').innerText(),/363\.5 mm/);
  assert.deepEqual(moved.movement.find(m => m.id === 'F1' && m.lineId === 'L1').displacementMm,[0,100,0]);
  assert.match(await download('[data-rack-shared-export="spacing-md"]'),/OFFSET displaced[\s\S]*BELOW_LIMIT/);
  await click('[data-bundle-open-rack-source]');
  await checkDrag();
  await checkCrossTierAndReserve();
  await page.setViewportSize({ width: 390, height: 844 });
  await at(section).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors,[]);
  console.log('Rack spacing browser benchmark',JSON.stringify({ bracket:pair(saved.spacingCalculation.pairs).spacing, alignedFlange:gap(aligned,'flange'),alignedGuide:gap(aligned,'guide'),
    coldFlange:gap(cold,'flange'),coldGuide:gap(cold,'guide'),coldGoverning:cold.minimumClearanceMm,
    movedFlange:gap(moved,'flange'),movedGoverning:moved.minimumClearanceMm,movedMargin:moved.marginMm,centeredWidth:expected.centeredRackWidthMm }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
