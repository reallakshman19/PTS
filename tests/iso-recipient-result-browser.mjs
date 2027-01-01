import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {startStaticServer} from './browserHarness.mjs';
import {revealIsoControl} from './iso-hud-browser-controls.mjs';

/** Actual project handover keeps the old analysis coverage on its new owner. */
export async function withIsoRecipient(browser, sourcePage, press, width, height, errors, run) {
  const control = process.env.ISO_ANALYSIS_RUNTIME_ROOT;
  assert.ok(control, 'Pinned full analysis recipient must be staged for the legacy solver checks.');
  const pending=sourcePage.waitForEvent('download');
  await press('[data-iso-action="save-project"]');
  const bytes=await readFile(await (await pending).path()),source=JSON.parse(bytes);
  const runtime=await startStaticServer(path.resolve(control));
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<768,acceptDownloads:true});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push('recipient '+width+': '+(e.stack??e.message)));
  try{
    const response=await page.goto('http://127.0.0.1:'+runtime.port+'/pipetools/index.html');
    assert.equal(response.status(),200);
    assert.match(await page.title(),/Simplified Analysis/);
    await page.locator('#iso3d-svg').waitFor();
    await page.locator('[data-iso-uxml-file]').setInputFiles({name:'pts-authored.json',mimeType:'application/json',buffer:bytes});
    await page.waitForFunction(()=>document.body.innerText.includes('Opened pts-authored.json'));
    const receipt=page.waitForEvent('download');
    await page.locator('[data-iso-action="save-project"]').click();
    const received=JSON.parse(await readFile(await (await receipt).path(),'utf8'));
    assert.deepEqual(received.doc.nodes,source.doc.nodes);
    assert.deepEqual(received.doc.segments,source.doc.segments);
    return await run(page);
  }finally{await context.close();runtime.server.close();}
}
export async function verifyRecipientResults(page,width) {
  const color=page.locator('[data-iso-color-mode]');
  const modes=['stress','disp','temp','temp2','pressure','material','wall'];
  // Full recipient: original solver, overlay, hover and case contracts.
  await color.selectOption('stress');
  await page.locator('[data-iso-open="solver"]').click();
  const modeValues = await page.locator('[data-iso-solver-select] option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(modeValues, ['AUTO','ISO_CASES','spatial-frame-3d','gc3d-cantilever']);
  await page.locator('[data-iso-run-solve]').click();
  await page.locator('.iso-result-summary').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.iso-result-summary', { hasText: 'Modes (Hz):' }).waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.iso-result-summary', { hasText: /wall check/i }).waitFor({ state: 'visible', timeout: 10000 });
  const editToggle = '[data-iso-strip] [data-iso-toggle-edit-mode]';
  assert.equal(await page.locator(editToggle).getAttribute('aria-pressed'), 'false', 'Solving locks the canvas for editing');
  assert.ok((await page.locator('#iso3d-svg svg.iso-svg-world-overlay').count()) === 1);
  assert.equal(await page.locator('[data-iso-legend="stress"]').count(),1);
  assert.equal(await page.locator('#iso3d-svg .iso-peak-callouts, #iso3d-svg [data-iso-legend]').count(),0);
  const hermiteCount = await page.locator('#iso3d-svg .iso-displaced path.iso-hermite-curve').count();
  assert.ok(hermiteCount >= 4, `Expected >=4 Hermite curved paths, got ${hermiteCount}`);
  const firstPathPts = await page.locator('#iso3d-svg path.iso-hermite-curve').first().getAttribute('d');
  assert.ok((firstPathPts?.match(/L/g) || []).length >= 4, `Expected multi-station Hermite curve, got ${firstPathPts}`);

  const supportVectors=page.locator('#iso3d-svg .iso-reaction-vectors line');
  assert.ok((await supportVectors.count()) >= 1, 'Support-on-steel vectors are visible by default');
  assert.ok((await page.locator('#iso3d-svg [data-iso-result-mode="supportLoad"]').count()) >= 1);
  assert.equal(await page.locator('#iso3d-svg [data-iso-result-mode="reaction"]').count(),0);
  await page.locator('[data-iso-overlay="reactions"]').click();
  assert.equal(await supportVectors.count(),0);
  await page.locator('[data-iso-overlay="reactions"]').click();
  assert.ok((await supportVectors.count()) >= 1);
  await page.locator('[data-iso-cycle-scale]').click();
  assert.match(await page.locator('[data-iso-deflection-scale]').textContent(), /×5/);
  await page.locator('[data-iso-flex-slider]').fill('50');
  await page.locator('[data-iso-flex-slider]').dispatchEvent('input');
  assert.equal(await page.locator('[data-iso-flex-pct]').textContent(), '50%');

  await page.locator('.iso-warns-details summary', { hasText: 'Segment Stresses' }).click();
  await page.locator('[data-iso-pick-seg="S1"]').click();
  assert.ok((await page.locator('#iso3d-svg .iso-seg.is-selected').count()) === 1);

  // 6b. Heatmaps are independent of the labels enabled on the canvas.
  for (const mode of [...modes.slice(1), modes[0]]) {
    await color.selectOption(mode);
    const legend = page.locator(`[data-iso-legend="${mode}"]`);
    await legend.waitFor();
    assert.equal(await legend.count(), 1, `Legend missing for ${mode}`);
    if (mode === 'temp') {
      assert.deepEqual(await legend.locator('span:has(i)').allTextContents(), ['350 °F']);
    }
    if (mode === 'temp2') {
      assert.equal(await legend.locator('span:has(i)').count(), 0, 'Missing OPE2 has no invented temperature band');
      assert.match(await legend.textContent(), /unset/);
    }
  }
  await revealIsoControl(page.locator('[data-iso-sel-color]'),width<768);
  await page.locator('[data-iso-sel-color]').fill('#22d3ee');
  await page.locator('[data-iso-sel-color]').dispatchEvent('input');
  await page.waitForFunction(() => Boolean(document.querySelector('#iso3d-svg .iso-seg.is-selected [stroke="#22d3ee"]')));
  await page.locator('[data-iso-sel-color]').fill('#facc15');
  await page.locator('[data-iso-sel-color]').dispatchEvent('input');

  const exportedSvg = await page.evaluate(() => document.querySelector('#iso3d-svg')?.outerHTML || '');
  assert.match(exportedSvg, /iso-svg-world-overlay/);
  assert.doesNotMatch(exportedSvg, /iso-svg-hud-overlay|iso-peak-callouts/);
  assert.match(exportedSvg, /iso-hermite-curve/);

  const kpiText = await page.locator('.iso-kpi-row').textContent();
  assert.match(kpiText, /mm/);
  assert.match(kpiText, /MPa/);

  if (width >= 1024) {
    // Desktop Hover tooltip, Wheel zoom, Keyboard Ctrl+Z / Escape
    // The full recipient can replace the result SVG during the preceding
    // selection-colour refresh. Wait for the real S1 line to exist and have
    // an actual drawable bounding rectangle; do not retry the hover itself.
    const s1SolvedBox = await page.waitForFunction(()=>{
      const el=document.querySelector('#iso3d-svg [data-seg-id="S1"] line');
      if(!el?.isConnected||!el.getClientRects().length)return null;
      const {x,y,width,height}=el.getBoundingClientRect();
      return width+height>0?{x,y,width,height}:null;
    }).then(h=>h.jsonValue());
    await page.mouse.move(s1SolvedBox.x + s1SolvedBox.width / 2, s1SolvedBox.y + s1SolvedBox.height / 2);
    await page.locator('[data-iso-hover-tip]').waitFor({ state: 'visible' });
    assert.match(await page.locator('[data-iso-hover-tip]').textContent(), /S1.*MPa/);
    await page.mouse.wheel(0, -180);
    await page.locator('#iso3d-canvas-host').focus();
    if (await page.locator('[data-iso-gesture-editor]').count()) {
      await page.keyboard.press('Escape');
      await page.locator('[data-iso-gesture-editor]').waitFor({state:'detached'});
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#iso3d-svg .iso-seg.is-selected').count(), 0);
    assert.equal(await page.locator('[data-iso-solver-panel]').isVisible(), true);
    await page.getByRole('button', { name: 'Hide right panel' }).click();
    assert.equal(await page.locator('[data-iso-solver-panel]').count(), 0);
    await page.getByRole('button', { name: 'Show right panel' }).click();
    assert.equal(await page.locator('[data-iso-solver-panel]').isVisible(), true);
  }
  if(!await page.locator('[data-iso-solver-select]').isVisible())await page.getByText('All methods and screening',{exact:true}).click();
  await page.locator('[data-iso-solver-select]').selectOption('spatial-frame-3d');
  await page.locator('[data-iso-run-solve]').click();
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
  assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);
  if(!await page.locator('[data-iso-solver-select]').isVisible())await page.getByText('All methods and screening',{exact:true}).click();
  await page.locator('[data-iso-solver-select]').selectOption('ISO_CASES');
  await page.locator('[data-iso-run-solve]').click();
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
  await page.locator('[data-iso-result-case]').waitFor({ state:'visible' });
  assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);

  return kpiText;
}

export async function verifyRecipientWall(page) {
  await page.locator('[data-iso-open="solver"]').click();
  await page.locator('[data-iso-run-solve]').click();
  await page.locator('.iso-result-summary', { hasText: /wall check/i }).waitFor({ state: 'visible', timeout: 10000 });
  const pendingResult=page.waitForEvent('download');
  await page.locator('[data-iso-export-results]').click();
  const result=JSON.parse(await readFile(await (await pendingResult).path(),'utf8'));
  const wall=result.raw.companionChecks.pressure.results;
  assert.equal(wall.members.find(member=>member.segmentId==='S1').status,'PASSED');
  assert.equal(wall.coverage.applicable,wall.members.length);
  assert.equal(wall.coverage.applicable,wall.coverage.passed+wall.coverage.failed+wall.coverage.unassessed);
  assert.match(await page.locator('[data-iso-wall-coverage] summary').textContent(),new RegExp(`${wall.coverage.passed}/${wall.coverage.applicable} passed`));
  return wall.coverage;
}
