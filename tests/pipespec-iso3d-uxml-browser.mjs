/** Headless Chromium E2E test proving Export UXML -> Clear -> Import UXML -> Solver parity in _site. */

import assert from 'node:assert/strict';
import {selectAnalysisTool} from './browserHarness.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteRoot = process.env.PIPESPEC_SITE_ROOT ? path.resolve(root, process.env.PIPESPEC_SITE_ROOT) : path.join(root, '_site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css', '.uxml': 'application/xml', '.xml': 'application/xml' };

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    let file = path.resolve(siteRoot, '.' + decodeURIComponent(u.pathname));
    if (u.pathname.endsWith('/')) file = path.join(file, 'index.html');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch { res.writeHead(404); res.end('Not Found'); }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/pipetools/index.html?fresh=1`;
const browser = await chromium.launch({ headless: true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, acceptDownloads: true });
  const press = selector=>pressIsoControl(page,selector,false);
  const editToggle='[data-iso-strip] [data-iso-toggle-edit-mode]';
  const ensureEdit=async()=>{
    if(await page.locator(editToggle).getAttribute('aria-pressed')!=='true')await press(editToggle);
    assert.equal(await page.locator(editToggle).getAttribute('aria-pressed'),'true');
  };
  const clearSketch=async()=>{
    await ensureEdit();
    // Clearing a test fixture after export intentionally discards only that fixture.
    const confirmClear=async dialog=>{
      if(dialog.type()==='confirm'&&/^Clear sketch will replace/.test(dialog.message()))await dialog.accept();
      else await dialog.dismiss();
    };
    page.on('dialog',confirmClear);
    try{
      await press('[data-iso-action="clear"]');
      await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===0);
    }finally{page.off('dialog',confirmClear);}
  };
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.click('[data-module="3D Iso Draw"]');
  await page.waitForSelector('#iso3d-svg');

  await press('[data-iso-action="sample"]');
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForSelector('.iso-kpi-row');
  const kpiBefore = (await page.locator('.iso-kpi-row').textContent()).trim();

  // Real browser Export UXML download
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    press('[data-iso-export-uxml]'),
  ]);
  const dlPath = await download.path();
  const uxmlBytes = await readFile(dlPath, 'utf8');
  assert.ok(uxmlBytes.includes('schemaVersion="uxml-topology-v1"'), 'Downloaded file should contain valid UXML');
  assert.ok(uxmlBytes.includes('piping-adapter/v1'), 'Exported UXML should use WT01 piping-adapter/v1 schema');
  assert.ok(uxmlBytes.includes('uxml-axes/1'), 'Browser download must declare its canonical axes');

  // Clear sketch (requires Edit Mode) then re-import exact downloaded UXML file (3 pipes + 2 1.5D elbows = 5 segs)
  assert.equal(await page.locator('[data-iso-action="clear"]').isDisabled(), true, 'Clear must be locked in View Mode');
  await clearSketch();
  await page.setInputFiles('[data-iso-uxml-file]', dlPath);
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 5);
  assert.equal(await page.locator('#iso3d-svg path.iso-elbow-arc').count(), 2);
  const bannerOk = await page.textContent('.iso-banner');
  assert.match(bannerOk, /Imported UXML/);

  // Re-solve restored model and verify identical KPIs
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForSelector('.iso-kpi-row');
  const kpiAfter = (await page.locator('.iso-kpi-row').textContent()).trim();
  assert.equal(kpiAfter, kpiBefore, 'Solver KPIs must remain identical after browser UXML round-trip');
  console.log(JSON.stringify({witness:'Z-loop UXML parity',kpiBefore,kpiAfter,uxmlBytesLength:uxmlBytes.length}));

  // Negative E2E check: malformed XML shows error banner without crashing app
  await page.setInputFiles('[data-iso-uxml-file]', { name: 'bad.uxml', mimeType: 'text/xml', buffer: Buffer.from('corrupt') });
  await page.waitForSelector('.iso-banner.is-err');
  const errTxt = await page.textContent('.iso-banner.is-err');
  assert.match(errTxt, /Invalid UXML/i);

  // WT01 preserves its source spring but cannot solve until the test supplies stiffness.
  await press('[data-iso-action="wt01"]');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 39);
  assert.equal(await page.locator('#iso3d-svg path.iso-elbow-arc').count(), 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await press('[data-iso-open="solver"]');
  assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
  // A successful solve intentionally exits Edit Mode; WT01 support repair is an explicit edit.
  await ensureEdit();
  await press('[data-iso-open="support"]');
  const springNode = await page.locator('[data-iso-sup-node] option').filter({hasText:'Spring'}).getAttribute('value');
  await page.locator('[data-iso-sup-node]').selectOption(springNode);
  await page.locator('[data-sup="stiffnessNPerMm"]').fill('2000');
  await press('[data-iso-support-preset="SPRING"]');
  await page.locator('[data-iso-sup-node]').selectOption('N33');
  await page.locator('[data-iso-gap-axis="Y"] [data-iso-gap-side="neg"] [data-iso-gap-mode]').selectOption('gap');
  await page.locator('[data-iso-gap-axis="Y"] [data-iso-gap-side="pos"] [data-iso-gap-mode]').selectOption('gap');
  await page.locator('[data-iso-gap-value="Y-neg"]').fill('3');
  await page.locator('[data-iso-gap-value="Y-pos"]').fill('3');
  await press('[data-iso-apply-gaps]');
  await press('[data-iso-open="solver"]');
  await press('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  const wtKpi = (await page.locator('.iso-kpi-row').textContent()).trim();

  // Pipe Rack (Section Designer L1) import -> solve -> Export WT01 UXML -> Clear -> Re-import parity
  const confirmRack=async dialog=>{
    if(dialog.type()==='confirm'&&/^Import rack layout will replace/.test(dialog.message()))await dialog.accept();
    else await dialog.dismiss();
  };
  page.on('dialog',confirmRack);
  try{
    await (await revealIsoControl(page.locator('[data-iso-rack-import]'))).selectOption('L1');
    await page.waitForFunction(()=>/Imported Pipe Rack L1/.test(document.querySelector('.iso-banner')?.textContent||''));
  }finally{page.off('dialog',confirmRack);}
  assert.notEqual(await page.locator('#iso3d-svg [data-seg-id]').count(),39,'Rack must replace the WT01 39-member witness');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg path.iso-elbow-arc').length === 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  const rackKpiBefore = (await page.locator('.iso-kpi-row').textContent()).trim();
  const [rackDl] = await Promise.all([page.waitForEvent('download'), press('[data-iso-export-uxml]')]);
  const rackDlPath = await rackDl.path();
  const rackXml = await readFile(rackDlPath, 'utf8');
  assert.ok(rackXml.includes('piping-adapter/v1') && rackXml.includes('TEMPERATURE-1'));
  await clearSketch();
  await page.setInputFiles('[data-iso-uxml-file]', rackDlPath);
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg path.iso-elbow-arc').length === 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  const rackKpiAfter=(await page.locator('.iso-kpi-row').textContent()).trim();
  // The exchange's reconstructed editor IDs may differ; compare governing physical component.
  const governingBefore=rackKpiBefore.match(/\((S\d+)\)/)?.[1],governingAfter=rackKpiAfter.match(/\((S\d+)\)/)?.[1];
  assert.ok(governingBefore&&governingAfter,'Each Rack solve must report a governing member');
  const restored=fromIsoUxmlXml(rackXml);
  const physicalId=restored.segments.find(s=>s.id===governingAfter)?.meta.sourceComponentId;
  assert.ok([governingBefore,'ELB_'+governingBefore].includes(physicalId),'Physical governing member must match original component');
  assert.equal(rackKpiAfter.replace('('+governingAfter+')','('+governingBefore+')'),rackKpiBefore,'Pipe Rack UXML round-trip numeric/status KPIs must match');

  // Retired Preview-only formula watermark: verify actual masked and review states.
  await page.click('[data-module="Settings"]');
  const visibility=page.locator('[data-formula-trace-mode]');
  assert.equal(await visibility.inputValue(),'masked');
  await page.click('[data-module="Pipe Span"]');
  const formulaTab=page.locator('[data-span-result="formula"]');
  if(!await formulaTab.isVisible())await page.locator('#span-results-toggle').click();
  await formulaTab.click();
  const spanFrame=page.locator('[data-span-result-panel="formula"] [data-formula-trace-frame]');
  assert.equal(await spanFrame.locator('.formula-trace-watermark').count(),0);
  assert.ok(await spanFrame.locator('[data-formula-trace-placeholder]').count()>0);
  await page.click('[data-module="Settings"]');
  await visibility.selectOption('full');
  await page.click('[data-module="Pipe Span"]');
  if(!await formulaTab.isVisible())await page.locator('#span-results-toggle').click();
  await formulaTab.click();
  assert.equal(await spanFrame.locator('.formula-trace-watermark').count(),0);
  assert.ok(await spanFrame.locator('td').count()>0);
  const selectAllowed=await spanFrame.locator('td:visible').first().evaluate(td=>{
    const ev=new Event('selectstart',{cancelable:true,bubbles:true});td.dispatchEvent(ev);
    return !ev.defaultPrevented&&getComputedStyle(td).userSelect!=='none';
  });
  assert.equal(selectAllowed,true);

  await page.click('[data-span-mode="report"]');
  assert.equal(await page.locator('#span-mode-report [data-formula-trace-frame]').count(),3);
  assert.equal(await page.locator('#span-mode-report .formula-trace-watermark').count(),0);

  await page.click('[data-module="2D Bundle Calc"]');
  await selectAnalysisTool(page,'screening2d');
  const screening=page.locator('[data-n3-section="screening-formula"]');
  if(!await screening.evaluate(el=>el.open))await screening.locator('summary').click();
  const screenFrame=page.locator('[data-n3-section="screening-formula"] [data-formula-trace-frame]');
  assert.equal(await screenFrame.locator('.formula-trace-watermark').count(),0);
  assert.ok(await screenFrame.locator('td').count()>0);
  await page.click('[data-module="Settings"]');
  await visibility.selectOption('masked');
  assert.equal(await page.locator('.formula-trace-watermark').count(),0);
  assert.equal(await visibility.inputValue(),'masked');

  console.log(JSON.stringify({ ok: true, kpiBefore, kpiAfter, wtKpi, rackKpiBefore, rackKpiAfter, rackGoverningPhysicalId:physicalId, uxmlBytesLength: uxmlBytes.length }));
} finally {
  await browser.close();
  server.close();
}
