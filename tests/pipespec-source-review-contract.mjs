import assert from 'node:assert/strict';

// Source warnings are mandatory for PARTIAL and unresolved-construction records,
// regardless of the optional detailed provenance preference.
export async function assertSourceReviewDefault(page) {
 const row=JSON.parse(await page.locator('#inspector-body [data-detail-json] pre').textContent());
 const required=row.dataStatus==='PARTIAL'||(String(row.componentType??row.componentFamily??row.component??'').toUpperCase()==='REDUCER'&&row.reducerType==='UNKNOWN');
 const panel=page.locator('#inspector-body .detail-provenance');
 assert.equal(await panel.count(),required?1:0,'mandatory partial warnings, optional complete-source detail');
 if(required){
  assert.equal(await panel.getAttribute('open'),'','mandatory review defaults open');
  assert.match(await panel.textContent(),/Source \/ runtime status/);
 }
}
