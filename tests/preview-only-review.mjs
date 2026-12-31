import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
export async function runPreviewOnlyReview(browser,origin,out){
 const receipts=[],errors=[];
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,acceptDownloads:true}),page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(origin+'/pipetools/index.html?fresh=1');
   await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
   const label=page.locator('#preview-only-label');
   const visit=async name=>{
    const tab=page.locator('[data-module='+JSON.stringify(name)+']');
    if(width<768&&!(await tab.isVisible())&&await page.locator('#mobile-module-trigger').isVisible())await page.locator('#mobile-module-trigger').click();
    await tab.click();
    await page.waitForFunction(name=>document.querySelector('[data-module='+JSON.stringify(name)+']')?.getAttribute('aria-current')==='page',name);
    assert.equal(await label.count(),1);
    const mobile=page.locator('#mobile-alpha-preview');
    if(name==='PipeSpec DB'){assert.equal(await label.isVisible(),false);assert.equal(await mobile.isVisible(),false);return {width,name,hidden:true};}
    const compact=width<768&&name!=='3D Iso Draw';
    assert.equal(await label.isVisible(),!compact);
    assert.equal(await mobile.isVisible(),compact);
    const shown=compact?mobile:label;
    assert.equal(await shown.textContent(),compact?'Preview':'Preview only');
    const layout=await shown.evaluate(n=>{
     const b=n.getBoundingClientRect(),r=n.parentElement.getBoundingClientRect(),nav=n.previousElementSibling?.getBoundingClientRect(),style=getComputedStyle(n);
     return {font:style.fontSize,color:style.color,pointer:style.pointerEvents,left:b.left,right:b.right,navRight:nav?.right,rowRight:r.right,top:b.top,bottom:b.bottom,viewport:innerWidth,theme:document.documentElement.dataset.theme,overflow:document.documentElement.scrollWidth>innerWidth+2};
    });
    assert.equal(layout.font,compact?'10px':'12px');
    assert.ok(layout.left>=-1&&layout.right<=layout.viewport+1&&!layout.overflow);
    if(!compact){
     assert.equal(layout.pointer,'none');
     assert.ok(Math.abs(layout.right-layout.rowRight)<2&&layout.left>=layout.navRight-1);
     assert.equal(layout.color,layout.theme==='light'?'rgb(146, 91, 0)':'rgb(234, 179, 8)');
    }
    assert.equal(await page.locator('#module-stage #preview-only-label').count(),0);
    return {width,name,...layout};
   };
   assert.equal(await label.isVisible(),false);
   for(const theme of ['dark','light']){
    if(await page.locator('html').getAttribute('data-theme')!==theme){await page.locator('#theme-toggle-btn').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
    for(const name of ['Pipe Span','Section Designer','2D Bundle Calc','3D Iso Draw','Reports','Settings','PipeSpec DB']){
     receipts.push({theme,...await visit(name)});
    }
   }
   await visit('Settings');
   const advanced=page.locator('[data-setting-field="showAdvanced3d"]');
   await advanced.selectOption('true');
   await page.locator('[data-module="3D Stress & Network"]').waitFor({state:'attached'});
   receipts.push(await visit('3D Stress & Network'));
   await visit('2D Bundle Calc');
   await page.screenshot({path:path.join(out,'preview-only-'+width+'.png')});
   await visit('Section Designer');
   await page.locator('#sd-section-svg').waitFor();
   const files=page.locator('[data-sd-files]');if(!await files.evaluate(n=>n.open))await files.locator('summary').click();
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-sd-action="export-json"]').click()]);
   const raw=await readFile(await download.path(),'utf8');
   assert.ok(JSON.parse(raw));assert.ok(!raw.includes('Preview only'));
   receipts.push({width,export:'actual section JSON excludes preview label'});
   await visit('PipeSpec DB');
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);assert.equal(receipts.length,48);
 await writeFile(path.join(out,'preview-only-review.json'),JSON.stringify({receipts,errors},null,2));
 console.log('PREVIEW_ONLY_REVIEW '+JSON.stringify({receipts,errors}));
}
