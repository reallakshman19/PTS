import { esc } from './units.js';
import { svgEl } from '../svg/safe.js';

const actionable = pair => ['NOT_QUALIFIED','ENVELOPE_REVIEW_REQUIRED'].includes(pair.status);
const reviewNeeded=pair=>actionable(pair)||pair.status==='INPUT_REVIEW_REQUIRED';
const pairLabel = pair => pair.lineIds.map((id,i)=>`${id} (T${pair.tiers[i]})`).join(' / ');
const mm = value => Number.isFinite(value) ? value.toFixed(1) + ' mm' : '—';

export function renderLayoutReviewNotice(layout) {
  const pairs=layout?.crossTierClearances??[],issues=pairs.filter(reviewNeeded);
  const datums=(layout?.diagnostics??[]).filter(d=>d.code==='RACK_TIER_BELOW_DRAWING_DATUM');
  const first=issues[0],message=first?`${pairLabel(first)}: ${first.status==='INPUT_REVIEW_REQUIRED'?'missing envelope inputs':mm(first.status==='NOT_QUALIFIED'?first.clearanceMm:first.envelopeClearanceMm)+' '+(first.status==='NOT_QUALIFIED'?'static clearance':'flange envelope; verify stations')}${issues.length>1?' · '+issues.length+' pair issues':''}`:'';
  const sourceReview=pairs.filter(p=>['ROUTE_REVIEW_REQUIRED','SUPPORT_REVIEW_REQUIRED'].includes(p.status)).length;
  const source=sourceReview?sourceReview+' pair(s) require actual whole-rack route/support clearance':'';
  const datum=datums.length?`${datums.length} tier(s) below drawing EL 0.000 m · confirm project datum`:'';
  return message||datum||source?`<div class="sd-layout-review-notice" role="status">${esc([message,datum,source].filter(Boolean).join(' · '))} <a href="#sd-layout-review" data-solver-target="sd-layout-review">Review results</a></div>`:'';
}

export function renderCrossTierReview(layout) {
  const pairs=layout?.crossTierClearances??[];
  if(!pairs.length)return '';
  return `<section class="sd-cross-tier-review"><h5>Cross-tier Y/Z clearance (mm)</h5><p>Static schematic straight-run pipe/insulation; flange envelope assumes shared station. Not swept clearance or a route collision check. Use Whole-rack analysis for authored routes.</p><div class="sd-spacing-scroll"><table class="sd-table"><thead><tr><th>Pair</th><th>Pipe / insulation</th><th>Flange envelope</th><th>Required</th><th>Status</th></tr></thead><tbody>${pairs.map(pair=>`<tr data-sd-cross-tier-pair="${esc(pair.lineIds.join(' '))}"><th>${esc(pairLabel(pair))}</th><td>${mm(pair.clearanceMm)}</td><td>${mm(pair.envelopeClearanceMm)}</td><td>${mm(pair.requiredClearanceMm)}</td><td class="${reviewNeeded(pair)?'fail':''}">${esc(pair.status)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

// Draw review rings over the two schematic sections. Do not intercept drag/select.
export function renderCrossTierConflictOverlay(layout) {
  return (layout?.crossTierClearances??[]).filter(actionable).map(pair=>svgEl('g',{'data-cross-tier-pair-alert':pair.lineIds.join(' '),'pointer-events':'none'},
    svgEl('title',{},esc(`${pairLabel(pair)} · ${mm(pair.clearanceMm)} static clearance`)) + pair.centers.map(([y,z],i)=>svgEl('circle',{cx:y,cy:-z,r:pair.radiiMm[i]+30,fill:'none',stroke:pair.status==='NOT_QUALIFIED'?'#ef4444':'#f59e0b','stroke-width':2,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'})).join(''))).join('');
}
