import assert from 'node:assert/strict';
import path from 'node:path';

// Re-enter with fresh compact dimensions. DOM visibility alone would miss a
// zero-height or clipped model viewport; verify actual visible pixel height.
export async function exerciseCompactSpanLayout(page,workspace){
 const drawing=page.locator('.pipe-span-physical-drawing'),svg=drawing.locator('svg');
 const results=page.locator('#span-results-toggle'),metrics=page.locator('#span-governing-toggle');
 const measurements=[];
 const measure=()=>drawing.evaluate(e=>{
  const r=e.getBoundingClientRect();
  let top=Math.max(r.top,0),bottom=Math.min(r.bottom,innerHeight);
  for(let p=e.parentElement;p;p=p.parentElement){
   if(!['hidden','clip','auto','scroll'].includes(getComputedStyle(p).overflowY))continue;
   const q=p.getBoundingClientRect();top=Math.max(top,q.top+p.clientTop);bottom=Math.min(bottom,q.top+p.clientTop+p.clientHeight);
  }
  const bar=document.querySelector('.span-drawing-tools');
  return {height:r.height,visible:Math.max(0,bottom-top),rootWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth,toolbarWidth:bar.clientWidth,toolbarScrollWidth:bar.scrollWidth};
 });
 // Re-rendering after an input/dock click may transiently detach or collapse
 // the old drawing. Wait for the same quantitative requirement, not for an
 // arbitrary sleep or a weaker DOM-visible check.
 async function settled(target,visible=true){
  const deadline=Date.now()+6000;let m,consecutive=0;
  do {m=await measure();const actual=visible?m.visible:m.height;
   if(actual>=target&&m.rootWidth<=m.viewportWidth+2){if(++consecutive>=2)return m;}else consecutive=0;
   await page.waitForTimeout(100);
  }while(Date.now()<deadline);
  assert.fail('Drawing did not reach expected dimensions: '+JSON.stringify(m));
 }
 for(const [width,height,target] of [[1024,768,250],[1366,768,300]]){
  await page.setViewportSize({width,height});
  await page.reload();await page.locator('[data-module="Pipe Span"]').click();await svg.waitFor({state:'visible'});
  assert.equal(await results.getAttribute('aria-expanded'),'false');
  assert.equal(await metrics.getAttribute('aria-expanded'),'false');
  const initial=await settled(target);assert.ok(initial.visible>=target,JSON.stringify(initial));assert.ok(initial.rootWidth<=width+2);
  assert.ok(initial.toolbarScrollWidth<=initial.toolbarWidth+2,JSON.stringify(initial));
  await page.locator('#span-fit').click();await svg.locator('[data-support-id="S2"]').click();
  assert.equal(await page.locator('#span-support-select').inputValue(),'S2');
  if(await results.getAttribute('aria-expanded')==='false')await results.click();
  assert.equal(await results.getAttribute('aria-expanded'),'true');assert.ok((await settled(250,false)).height>=250);
  await results.click();assert.equal(await results.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#span-support-select').inputValue(),'S2');
  await metrics.click();assert.ok(await page.locator('#span-governing-metrics').isVisible());await metrics.click();
  const restored=await settled(target);assert.ok(restored.visible>=target,JSON.stringify(restored));
  await page.screenshot({path:path.join(workspace,'span-compact-'+width+'.png')});
  measurements.push({width,height,initial,restored});
 }
 // Entry from the active workbench on a mobile viewport (no page reload).
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);
 const mobile=await settled(100);assert.ok(mobile.visible>=100,JSON.stringify(mobile));assert.ok(mobile.rootWidth<=392);
 await page.screenshot({path:path.join(workspace,'span-compact-mobile.png')});
 measurements.push({width:390,height:844,mobile});
 await page.setViewportSize({width:1500,height:1050});await page.reload();
 console.log('SPAN_COMPACT_LAYOUT_PROOF '+JSON.stringify(measurements));
}
