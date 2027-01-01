import { buildIsoOverlayLegend } from '../../../src/iso3d/isoOverlayModes.js';
import {normalizeIsoModelColor} from './isoModelDisplay.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderIsoOverlayReadouts(iso) {
  if (!iso.doc.segments.length) return '';
  const mode=normalizeIsoModelColor(iso.overlay.colorMode);
  const legend=buildIsoOverlayLegend(iso.doc,null,mode,'',iso.solverConfig);
  const missing=legend.missing>0&&!legend.items.some(item=>/unset/i.test(item.label))?`<span>${legend.missing} unset</span>`:'';
  const swatches=legend.items.map(({label,color})=>`<span><i style="--iso-key-color:${esc(color)}" aria-hidden="true"></i>${esc(label)}</span>`).join('');
  return `<div class="iso-map-readouts"><div class="iso-map-key" data-iso-legend="${esc(mode)}" aria-label="${esc(legend.title)} legend"><strong>${esc(legend.title)}</strong>${swatches}${missing}</div></div>`;
}
export function bindIsoOverlayReadouts() {}
