import {parseNumericDefault} from './numericDefaults.js';
import {triggerFileDownload} from '../sectionDesigner/exports.js';
import { summarizeDbIndex } from '../db/dbCoverage.js';
import { PIPE_SPAN_CONSTANT_FIELDS } from '../pipeSpan/catalog.js';
import { exportSourceSvgOffsetsPayload } from '../svg/sourceSvgOffsetStore.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderSettingsMain(state, actions = {}, host = document.getElementById('module-stage')) {
  if (!host) return;
  const settings = state.settings ?? {};
  const offsetsPayload = exportSourceSvgOffsetsPayload();
  const offsetEntries = Object.entries(offsetsPayload.offsets || {});
  const dbSummary = summarizeDbIndex(state.dbIndex);

  host.innerHTML = `<div class="settings-shell" data-settings-view="true">
    <header class="pipe-span-header">
      <div><h3>Suite Settings & Calibration</h3><p>Manage theme, table density, calculator defaults, and SVG calibration overrides.</p></div>
      <div class="pipe-span-header-actions">
        <button class="detail-icon-btn" type="button" id="settings-reset-btn">Reset to Defaults</button>
        <button class="primary" type="button" id="settings-save-btn">Save Defaults</button>
        <span role="status" aria-live="polite" id="settings-defaults-status">${esc(host.dataset.defaultsStatus??"Numeric defaults apply only after Save.")}</span>
      </div>
    </header>
    <div class="settings-grid">
      ${appearanceCard(settings)}
      ${bundleDefaultsCard(settings)}
      ${pipeSpanDefaultsCard(settings)}
      ${svgAndDbCard(offsetEntries, dbSummary, host.dataset.offsetStatus)}
    </div>
  </div>`;

  bindSettingsEvents(host, actions, offsetsPayload, settings);
}

function appearanceCard(settings) {
  const layout = settings.pipeSpecLayout || 'split';
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Appearance & Pipe and Fitting data</h4></div>
    <div class="bundle-form-grid">
      <label>Formula trace visibility<select data-formula-trace-mode data-setting-field="formulaTraceMode"><option value="masked" ${settings.formulaTraceMode==='masked'?'selected':''}>Masked (default)</option><option value="compact" ${settings.formulaTraceMode==='compact'?'selected':''}>Compact</option><option value="full" ${settings.formulaTraceMode==='full'?'selected':''}>Engineering review (full)</option></select><small>Controls displayed traces and report exports. Engineering results and warnings stay visible. Not IP security: local calculation code, editable project files, benchmark fixtures and lossless archives may contain full detail.</small></label><label>Color Theme<select data-setting-field="theme">
        <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Dark Engineering</option>
        <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Light Daylight</option>
      </select></label>
      <label>Pipe and Fitting data Pane Preset<select data-setting-field="pipeSpecLayout">
        <option value="split" ${layout === 'split' ? 'selected' : ''}>Balanced 3-Pane Split</option>
        <option value="focus-table" ${layout === 'focus-table' ? 'selected' : ''}>Wide Table Focus</option>
        <option value="focus-svg" ${layout === 'focus-svg' ? 'selected' : ''}>Wide SVG Focus</option>
      </select></label>
      <label>Default Table Density<select data-setting-field="tableCompact">
        <option value="true" ${settings.tableCompact ? 'selected' : ''}>Compact Rows</option>
        <option value="false" ${!settings.tableCompact ? 'selected' : ''}>Cozy Rows</option>
      </select></label>
      <label>Source and engineering status<select data-setting-field="showSourceEngineeringStatus"><option value="false" ${!settings.showSourceEngineeringStatus?'selected':''}>Hidden</option><option value="true" ${settings.showSourceEngineeringStatus?'selected':''}>Visible</option></select></label>
      <label>Show advanced 3D calculations<select data-setting-field="showAdvanced3d"><option value="false" ${!settings.showAdvanced3d?'selected':''}>Hidden</option><option value="true" ${settings.showAdvanced3d?'selected':''}>Visible</option></select></label>
      <label>Default static method (new Bundle / Rack)<select data-setting-field="defaultStaticMethod">${staticMethodOptions(settings.defaultStaticMethod,settings.showAdvanced3d)}</select></label>
      <label>Default Table Columns<select data-setting-field="tableShowAllColumns">
        <option value="false" ${!settings.tableShowAllColumns ? 'selected' : ''}>Key Columns (6)</option>
        <option value="true" ${settings.tableShowAllColumns ? 'selected' : ''}>All Columns</option>
      </select></label>
    </div>
  </section>`;
}

function bundleDefaultsCard(settings) {
  const b = settings.bundleDefaults ?? {};
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>2D Bundle Calc Defaults</h4></div>
    <div class="bundle-form-grid">
      <label>Default Unit System<select data-setting-field="bundleUnits">
        <option value="SI" ${settings.bundleUnits === 'SI' ? 'selected' : ''}>SI Metric (mm / m / MPa / N)</option>
        <option value="Imperial" ${settings.bundleUnits === 'Imperial' ? 'selected' : ''}>Imperial (in / ft / psi / lbs)</option>
      </select></label>
      <label>Bundle clearance (mm)<input type="number" step="any" data-bundle-default="rackClearanceMm" value="${esc(b.rackClearanceMm)}"></label>
      <label>Bundle fallback metal density (kg/m³)<input type="number" step="any" data-bundle-default="rackPipeDensityKgM3" value="${esc(b.rackPipeDensityKgM3)}"></label>
      <label>Friction Factor (μ)<input type="number" step="any" min="0" data-bundle-default="frictionFactor" value="${esc(b.frictionFactor)}"></label>
      <label data-zero-friction-confirm hidden><input type="checkbox" data-zero-friction-accept> Confirm deliberately frictionless default (μ = 0)</label>
      <label>Natural Freq Factor C<input type="number" step="0.05" data-bundle-default="freqFactorC" value="${esc(b.freqFactorC)}"></label>
      <label>Insulation Density (kg/m³)<input type="number" step="any" data-bundle-default="insulationDensity" value="${esc(b.insulationDensity)}"></label>
      <label>Ambient Temp (°C)<input type="number" step="any" data-bundle-default="ambientTemp" value="${esc(b.ambientTemp)}"></label>
    </div>
  </section>`;
}

function pipeSpanDefaultsCard(settings) {
  const ps = settings.pipeSpanDefaults ?? {};
  const fields = PIPE_SPAN_CONSTANT_FIELDS.map((f) => `<label>${esc(f.label)} (${esc(f.unit)})
    <input type="number" step="${esc(f.step)}" data-span-default="${esc(f.key)}" value="${esc(ps[f.key])}"></label>`).join('');
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Pipe Support Span Constant Defaults</h4></div>
    <div class="bundle-form-grid">${fields}</div>
  </section>`;
}

function svgAndDbCard(offsetEntries, dbSummary, status) {
  const offsetRows = offsetEntries.length
    ? offsetEntries.map(([code, off]) => `<div class="bundle-kv-row"><span>${esc(code)}</span><strong>zoom ${Math.round((off.scale || 1) * 100)}% · pan ${esc(off.panX)},${esc(off.panY)}</strong></div>`).join('')
    : '<p class="muted">No local Fix Offset overrides saved in browser storage.</p>';

  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>DXF SVG Calibration & DB Status</h4>
      <span class="chip">${esc(dbSummary.indexedRows)}/${esc(dbSummary.sourceRows)} DB rows · SVG ${esc(dbSummary.svgReady)}/${esc(dbSummary.families)}</span>
    </div>
    <div class="bundle-form-grid">
      <div class="bundle-subbar-actions">
        <button class="detail-icon-btn" type="button" id="settings-copy-offsets">Copy Offsets JSON</button>
        <button class="detail-icon-btn" type="button" id="settings-download-offsets">Download Offsets JSON</button>
        <button class="detail-icon-btn" type="button" id="settings-clear-offsets" ${offsetEntries.length ? '' : 'disabled'}>Clear Local Offsets</button>
      </div>
    </div>
    <div>${offsetRows}</div>
    <p class="muted" id="settings-status-msg" role="status" aria-live="polite">${esc(status??"Drawing views are stored locally in browser.")}</p>
  </section>`;
}

function bindSettingsEvents(host, actions, offsetsPayload, settings) {
  const numbers=[...host.querySelectorAll('[data-span-default],[data-bundle-default]')];
  const groupOf=el=>el.dataset.spanDefault?'pipeSpanDefaults':'bundleDefaults';
  const keyOf=el=>el.dataset.spanDefault??el.dataset.bundleDefault;
  const dirty=()=>numbers.some(el=>el.value!==String(settings[groupOf(el)]?.[keyOf(el)]??''));
  const zeroConfirm=host.querySelector('[data-zero-friction-confirm]');
  const zeroAccept=host.querySelector('[data-zero-friction-accept]');
  const friction=host.querySelector('[data-bundle-default="frictionFactor"]');
  const needsZero=()=>friction?.value.trim()!==''&&Number(friction?.value)===0&&settings.bundleDefaults?.frictionFactor!==0;
  const showZero=()=>{zeroConfirm.hidden=!needsZero();if(!needsZero())zeroAccept.checked=false;};
  const notice=text=>{host.dataset.defaultsStatus=text;const el=host.querySelector('#settings-defaults-status');if(el)el.textContent=text;};
  numbers.forEach(el=>el.addEventListener('input',()=>{el.removeAttribute('aria-invalid');el.setCustomValidity('');showZero();notice('Unsaved numeric defaults. Save to apply.');}));
  showZero();
  host.querySelector('#settings-save-btn')?.addEventListener('click', () => {
    const patch={pipeSpanDefaults:{},bundleDefaults:{}};
    for(const el of numbers){
      const group=groupOf(el),key=keyOf(el),parsed=parseNumericDefault(group,key,el.value);
      el.setCustomValidity(parsed.ok?'':parsed.reason);
      el.setAttribute('aria-invalid',String(!parsed.ok));
      if(!parsed.ok){notice(key+': '+parsed.reason+' No defaults changed.');el.reportValidity();return;}
      if(parsed.value!==settings[group]?.[key])patch[group][key]=parsed.value;
    }
    if(needsZero()&&!zeroAccept.checked){notice('Confirm explicit zero friction before saving. No defaults changed.');zeroAccept.focus();return;}
    notice('Numeric defaults saved; changed fields applied to the current calculation.');
    actions.updateSettings?.(patch);
  });
  host.querySelector('#settings-reset-btn')?.addEventListener('click', () => {
    if(!globalThis.confirm('Restore factory preferences and numeric defaults? Existing engineering inputs will be retained.'+(dirty()?' Unsaved defaults will be discarded.':'')))return;
    notice('Factory preferences restored; existing engineering inputs retained.');
    actions.resetSettings?.();
  });
  host.querySelectorAll('[data-setting-field]').forEach((el) => el.addEventListener('change', () => {
    const key=el.dataset.settingField;
    if(dirty()){el.value=String(settings[key]??'');notice('Save numeric defaults before changing other options. No defaults changed.');return;}
    const value=el.value==='true'?true:el.value==='false'?false:el.value;
    notice('Preference saved and applied.');
    actions.updateSettings?.({[key]:value});
  }));
  host.querySelector('#settings-copy-offsets')?.addEventListener('click', async () => {
    const text = JSON.stringify(offsetsPayload, null, 2);
    try {
      if(!globalThis.navigator?.clipboard?.writeText)throw Error('Clipboard unavailable');
      await globalThis.navigator.clipboard.writeText(text);
      setMsg(host,'Local SVG offset overrides JSON copied.');
    }catch{setMsg(host,'Clipboard unavailable or permission denied. Use Download Offsets JSON.');}
  });
  host.querySelector('#settings-download-offsets')?.addEventListener('click',()=>{if(triggerFileDownload('pipetools-svg-offsets.json',JSON.stringify(offsetsPayload,null,2),'application/json'))setMsg(host,'Local SVG offset overrides JSON downloaded.');});
  host.querySelector('#settings-clear-offsets')?.addEventListener('click', () => {
    const count=Object.keys(offsetsPayload.offsets??{}).length;
    if(!count||!globalThis.confirm('Clear '+count+' locally saved drawing calibration override(s)? Committed defaults and engineering inputs are retained. Download the offsets JSON first if you need a backup.'))return;
    try{globalThis.localStorage.removeItem('pipetools.dxf.sourceSvgOffsets.v1');host.dataset.offsetStatus='Cleared '+count+' local calibration override(s).';actions.rerender?.();}
    catch{setMsg(host,'Unable to clear local calibration overrides. No deletion confirmed.');}
  });
}

function setMsg(host, text) {
  const el = host.querySelector('#settings-status-msg');
  if (el) el.textContent = text;
}
import { staticMethodOptions } from '../common/analysisMethodView.js';
