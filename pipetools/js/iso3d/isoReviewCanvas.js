/** Edition-specific as-drawn clearance overlay called by the shared renderer. */
import {visibleIsoDrawer} from './isoPresentation.js';
import {isoSupportLinkEsc as esc} from './isoSupportFocus.js';
const reportOf=iso=>{
  const c=iso.modelClash;
  return visibleIsoDrawer(iso)==='review'&&c?.status==='DONE'&&c.nodes===iso.doc.nodes&&c.segments===iso.doc.segments&&
    c.pipeRows===iso.catalog?.pipeRows&&c.rows===iso.catalog?.rows?c.report:null;
};
export const isoReviewTrueScale=iso=>Boolean(reportOf(iso));
export function renderIsoReviewDeformation(){return '';} // No structural displacement exists in the modelling edition.
export function renderIsoReviewCanvas(iso,host,projection,project){
  const report=reportOf(iso),points=new Map(),rows=report?.rows??[],view=projection.view;
  const svg=rows.map(row=>{
    const pair=row.points?.map(project);if(pair?.length!==2||pair.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return '';
    const [a,b]=pair,p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};points.set(row.id,p);
    if(p.x<0||p.x>view.width||p.y<0||p.y>view.height)return '';
    return `<g class="iso-review-marker" data-iso-model-clash-marker="${esc(row.id)}"><title>${esc(row.name)} · ${esc(row.severity)}</title><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke-dasharray="4 3"/><circle cx="${p.x}" cy="${p.y}" r="6"/></g>`;
  }).join('');
  return {svg,points,layout:null};
}
export function showIsoReviewLayout(){} // The model review owns its count and coverage.
