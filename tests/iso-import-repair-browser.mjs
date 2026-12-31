import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { BEND_ID, REST_IDS,frictionRestGraph,frictionRestXml,tangentElbowXml } from './iso-import-repair-fixture.mjs';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';
import { fromIsoUxmlXml,serializeIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';

async function open(browser,origin,width,xml) {
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},hasTouch:width===390,acceptDownloads:true});
  const page=await context.newPage();
  try {
    await page.goto(origin+'/pipetools/index.html?fresh=1');
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]'));
    const tab=page.locator('[data-module="3D Iso Draw"]');
    if (!await tab.isVisible()) await page.locator('#mobile-module-trigger').click();
    await tab.click();
    const press=selector=>pressIsoControl(page,selector,width===390);
    await press('[data-iso-toggle-edit-mode]');
    await page.locator('[data-iso-uxml-file]').setInputFiles({name:'source-repair.uxml',mimeType:'text/xml',buffer:Buffer.from(xml)});
    await page.locator('.iso-banner',{hasText:/Imported/}).waitFor();
    return {context,page,press};
  } catch (error) {
    await context.close();
    throw error;
  }
}

export async function runIsoImportRepairBrowser(browser,origin,out) {
  for (const width of [1440,390]) {
    const map=await open(browser,origin,width,frictionRestXml());
    try {
      const {page,press}=map;
      await press('[data-iso-table-toggle]');
      await press('[data-iso-table-view="restraints"]');
      const row=page.locator(`[data-iso-table-row="${REST_IDS[2]}"]`);
      assert.match(await row.textContent(),/Needs mapping/);
      await page.locator('[data-iso-table-rest-status]').selectOption('Needs mapping');
      await press(`[data-iso-source-rest-map="${REST_IDS[2]}"]`);
      const form=page.locator('[data-iso-source-rest-form]');
      assert.equal(await form.locator('[name="friction"]').inputValue(),'0.3');
      await form.locator('[name="mode"]').selectOption('ideal');
      await press('[data-iso-source-rest-form] button[type="submit"]');
      await form.locator("output").filter({hasText:"Confirm a nonnegative clearance"}).waitFor();
      await form.locator('[name="guideNeg"]').fill('3');
      await form.locator('[name="guidePos"]').fill('1');
      await press('[data-iso-source-rest-form] button[type="submit"]');
      await form.waitFor({state:'detached'});
      await page.locator('[data-iso-table-rest-status]').selectOption('Applied');
      assert.match(await row.textContent(),/Applied/);
      await press(`[data-iso-source-rest-focus="${REST_IDS[2]}"]`);
      await page.locator('[data-iso-support-sheet]').waitFor();
      await page.locator('#iso3d-svg [data-node-support]').waitFor();
      await page.screenshot({path:path.join(out,`iso-import-rest-${width}.png`)});
      const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
      const reopened=fromIsoUxmlXml(await readFile(await download.path(),'utf8'));
      assert.ok(reopened.nodes.some(node=>node.meta?.isoSupport?.sourceSupportId===REST_IDS[2]));
      await press('[data-iso-action="undo"]');
      await press('[data-iso-table-toggle]');
      await press('[data-iso-table-view="restraints"]');
      await page.locator('[data-iso-table-rest-status]').selectOption('Needs mapping');
      assert.match(await row.textContent(),/Needs mapping/);
    } finally { await map.context.close(); }

    const elbows=await open(browser,origin,width,tangentElbowXml());
    try {
      const {page,press}=elbows;
      await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
      await press('[data-iso-topology-preview="elbows"]');
      const preview=page.locator('[data-iso-topology-plan]');
      assert.match(await preview.textContent(),/152\.4 mm \/ C2E 152\.4 mm/);
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
      assert.equal(await preview.locator(`[data-iso-topology-elbow="${BEND_ID}"]`).isChecked(),true);
      await press('[data-iso-topology-apply]');
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),1);
      await page.screenshot({path:path.join(out,`iso-import-elbow-${width}.png`)});
      await press('[data-iso-drawer-tabs] [data-iso-open="process"]');
      assert.equal(await page.locator('[data-proc="tInstall"]').getAttribute('placeholder'),'69.8');
      await press('[data-iso-unit="temp"]');
      assert.equal(await page.locator('[data-proc="tInstall"]').getAttribute('placeholder'),'21');
      await press('[data-iso-action="undo"]');
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
      await reviewBulkTopologyPopup(page,press,width,out);
    } finally { await elbows.context.close(); }

    await reviewBulkFixes(browser,origin,out,width);
  }
  await reviewCii14Native(browser,origin,out);
}

async function reviewCii14Native(browser,origin,out){
  const xml=await readFile(new URL('../fixtures/cii14-review-project-control.uxml',import.meta.url),'utf8');
  const {context,page,press}=await open(browser,origin,1440,xml);
  try {
    await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
    const section=page.locator('[data-iso-cii-review]');await section.waitFor();
    await press('[data-iso-topology-preview="elbows"]');
    const preview=page.locator('[data-iso-topology-plan]');await preview.waitFor();
    assert.match(await preview.textContent(),/source corner.*support|source corner.*restraint/i);
    await section.locator('[data-iso-cii-far-tangent]').check();await press('[data-iso-topology-preview="elbows"]');
    await preview.getByText(/station 20 support/).waitFor();assert.match(await preview.textContent(),/radius 100 → 100 mm/);
    await press('[data-iso-topology-apply]');await page.locator('#iso3d-svg .iso-elbow-arc').waitFor();
    await press('[data-iso-topology-preview="rigids"]');
    await preview.getByText(/123.4567 N exact native dry body weight/).waitFor();
    await press('[data-iso-topology-apply]');
    await section.getByText(/1 reviewed dry rigid weights/).waitFor();
    await press('[data-iso-topology-preview="exact-elbows"]');await preview.getByText(/exact source R 100 mm/).waitFor();await press('[data-iso-topology-apply]');await section.getByText(/1 exact elbow port reviews/).waitFor();
    await page.screenshot({path:path.join(out,'iso-cii14-reviewed-custody-1440.png')});
    await press('[data-iso-drawer-tabs] [data-iso-open="review"]');
    const blockers=page.locator('summary',{hasText:/handover input issues/});await blockers.waitFor();
    assert.match(await blockers.evaluate(s=>s.parentElement.textContent),/Original CII14 geometry review source/);
    const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
    const bytes=await readFile(await download.path(),'utf8'),saved=fromIsoUxmlXml(bytes);
    assert.equal(saved.cii14SourceReview.rawText,xml);assert.equal(saved.cii14SourceReview.rigidReviews.length,1);assert.equal(saved.cii14SourceReview.farTangentReviews.length,1);
    page.once('dialog',d=>d.accept());await page.locator('[data-iso-uxml-file]').setInputFiles({name:'cii14-reviewed.uxml',mimeType:'text/xml',buffer:Buffer.from(bytes)});
    await page.locator('.iso-banner',{hasText:/Imported/}).waitFor();await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
    await section.getByText(/1 reviewed dry rigid weights/).waitFor();assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),1);
  }finally{await context.close();}
}

async function reviewBulkTopologyPopup(page,press,width,out) {
  await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
  await press('[data-iso-bulk-open="topology"]');
  assert.match(await page.locator('[data-iso-bulk-detail="source"]').textContent(),/Imported elbow warnings \(1\)/);
  await press('[data-iso-bulk-pin]');
  const popup=page.locator('[data-iso-bulk-popup]');
  assert.equal(await popup.evaluate(el=>el.matches(':popover-open')),true);
  assert.equal(await page.locator('[data-iso-bulk-form]').count(),1);
  const initial=await popup.boundingBox();
  const edge=popup.locator('[data-iso-bulk-resize]');
  if (width===1440) {
    await edge.waitFor({state:'visible'});
    // A catalogue completion or inspector change may rerender the popup
    // while the existing resize button is being targeted. Its DOM identity
    // must survive; the original drag and geometry assertions below remain.
    const heldGrip=await edge.elementHandle();
    assert.ok(heldGrip,'floating bulk resize control exists');
    await page.locator('[data-iso-drawer-tabs] [data-iso-open="process"]').press('Enter');
    const grip=await heldGrip.boundingBox();
    assert.ok(grip,'floating bulk resize control remains visible after a real inspector rerender');
    assert.equal(await heldGrip.evaluate(el=>el===document.querySelector('[data-iso-bulk-resize]')),true);
    const x=grip.x+grip.width/2, y=grip.y+grip.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.locator('[data-iso-drawer-tabs] [data-iso-open="settings"]').press('Enter');
    await page.mouse.move(x+40,y+28);
    await page.mouse.up();
    assert.ok((await popup.boundingBox()).width>initial.width+20);
  } else {
    await edge.press('ArrowUp');
    assert.ok((await popup.boundingBox()).height<initial.height-10);
  }
  await page.locator('[data-iso-drawer-tabs] [data-iso-open="process"]').press('Enter');
  assert.equal(await popup.evaluate(el=>el.matches(':popover-open')),true);
  await press('[data-iso-bulk-popup] form button[type="submit"]');
  assert.match(await popup.locator('[data-iso-bulk-review]').textContent(),/1 ready.*152\.4 mm/s);
  const frame=await popup.boundingBox(), apply=await popup.locator('[data-iso-bulk-apply]').boundingBox();
  assert.ok(apply.y+apply.height<=frame.y+frame.height-20,'Apply stays visible below the scrollable findings');
  assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
  await page.screenshot({path:path.join(out,`iso-topology-popup-${width}.png`)});
  await press('[data-iso-bulk-popup] [data-iso-bulk-apply]');
  assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),1);
  await press('[data-iso-bulk-popup] [data-iso-bulk-pin]');
  await popup.waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-iso-drawer-host] [data-iso-bulk-form]').count(),1);
  await press('[data-iso-action="undo"]');
  assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
}

async function reviewBulkFixes(browser,origin,out,width) {
  const graph=frictionRestGraph();
  graph.components.filter(component=>component.type==='PIPE').forEach((pipe,index)=>{
    if (index<2) pipe.rawAttributes['PIPETOOLS-LINE-NO']='RUN-A';
    else delete pipe.pipelineRef;
  });
  const {context,page,press}=await open(browser,origin,width,serializeIsoUxmlGraph(graph));
  try {
    await press('[data-iso-drawer-tabs] [data-iso-open="review"]');
    const blockers=page.locator('summary',{hasText:/handover input issues/});
    const preview=page.locator('[data-iso-bulk-review]');
    const submit='[data-iso-bulk-form] button[type="submit"]';
    await press('[data-iso-bulk-open]');
    assert.match(await blockers.textContent(),/3 handover input issues/);
    await press(submit);
    assert.match(await preview.textContent(),/2 ready · 1 skipped · 2 preflight blockers/);
    assert.match(await blockers.textContent(),/3 handover input issues/);
    await press('[data-iso-bulk-apply]');
    assert.match(await blockers.textContent(),/2 handover input issues/);
    assert.match(await blockers.evaluate(summary=>summary.parentElement.textContent),/Only 2 of 6 independent rigid-body directions/);
    await press('[data-iso-action="undo"]');
    assert.match(await blockers.textContent(),/3 handover input issues/);
    await press('[data-iso-bulk-open]');
    await press('[data-iso-bulk-tab="process"]');
    const group=page.locator('[name="groupKey"]');
    await group.selectOption({label:'Line No RUN-A (2)'});
    assert.equal(await page.locator('[data-iso-bulk-form] [name="tInstall"]').inputValue(),'21');
    const pressure=page.locator('[data-iso-bulk-form] [name="internalMPa"]');
    await pressure.fill('1.5');
    await pressure.press('Enter');
    assert.match(await preview.textContent(),/S1.*1\.5 MPa.*S2.*1\.5 MPa/s);
    assert.equal(await preview.locator('[data-record="S3"]').count(),0);
    await pressure.fill('2');
    assert.equal(await page.locator('[data-iso-bulk-apply]').isDisabled(),true);
    await group.selectOption({label:'114.3 mm OD / Sch 40 (1)'});
    assert.equal(await pressure.inputValue(),'');
    await pressure.fill('3');
    await page.screenshot({path:path.join(out,`iso-bulk-fixes-${width}.png`)});
    await press(submit);
    assert.match(await preview.textContent(),/S3.*3 MPa/s);
    assert.equal(await preview.locator('[data-record="S1"]').count(),0);
    await press('[data-iso-bulk-apply]');
    const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
    const reopened=fromIsoUxmlXml(await readFile(await download.path(),'utf8'));
    assert.deepEqual(reopened.segments.map(piece=>piece.meta.internalMPa),[undefined,undefined,3]);
    await press('[data-iso-action="undo"]');
    const [undone]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
    assert.ok(fromIsoUxmlXml(await readFile(await undone.path(),'utf8')).segments.every(piece=>piece.meta.internalMPa===undefined));
  } finally { await context.close(); }
}
