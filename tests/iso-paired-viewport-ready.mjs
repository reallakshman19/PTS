import assert from 'node:assert/strict';
// Compare complete SVG, real pointer hits and graph results at identical
// physical projection dimensions; layout performance is tested separately.
// No model/camera injection: only a real panel toggle and viewport resize.
export async function matchIsoProjection(page,reference){
 const read=()=>page.evaluate(()=>{const v=document.querySelector('#iso3d-canvas-host')._isoProj?.view;return v&&{width:v.width,height:v.height};});
 await page.waitForFunction(()=>document.querySelector('#iso3d-canvas-host')._isoProj?.view?.width>40);
 if(!reference)return read();
 const toggle=page.locator('[data-iso-explorer-toggle]');
 if(await toggle.count()&&await toggle.getAttribute('aria-expanded')==='true'){await toggle.click();await page.locator('[data-iso-left-explorer]').waitFor({state:'hidden'});}
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await settle();
 for(let attempt=0;attempt<3;attempt++){
  const current=await read();if(current.width===reference.width&&current.height===reference.height)break;
  const outer=page.viewportSize();await page.setViewportSize({width:outer.width+reference.width-current.width,height:outer.height+reference.height-current.height});await settle();
 }
 assert.deepEqual(await read(),reference,'paired SVG projection dimensions must match exactly before import');return reference;
}
