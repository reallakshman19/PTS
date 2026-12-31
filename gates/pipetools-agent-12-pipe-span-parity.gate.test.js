import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const lines = (path) => read(path).split('\n').length;
const MAX_NATIVE_MODULE_LINES = 300;

test('Agent 12 keeps pipe span modules below relaxed 300-line gate', () => {
  assert.ok(lines('pipetools/js/pipeSpan/ui.js') <= MAX_NATIVE_MODULE_LINES, 'pipe span ui module must stay at or below 300 lines');
  assert.ok(lines('pipetools/js/svg/pipeSpan.js') <= MAX_NATIVE_MODULE_LINES, 'pipe span svg module must stay at or below 300 lines');
});

test('Pipe Span uses the current workstation with distinct mode, input and result docks', () => {
  const layout = read('pipetools/js/pipeSpan/workstationLayout.js');
  assert.match(layout, /no-calculator-rail/);
  assert.match(layout, /span-input-rail/);
  assert.match(layout, /span-canvas/);
  assert.match(layout, /span-result-rail/);
  assert.match(layout, /Calculation report/);
  assert.match(layout, /Formula trace/);
});

test('Pipe Span renders method comparison and source-parity sketch', () => {
  const ui = read('pipetools/js/pipeSpan/ui.js');
  const svg = read('pipetools/js/svg/pipeSpan.js');
  assert.match(ui, /Continuous span/);
  assert.match(ui, /Simply supported span/);
  assert.match(ui, /Indentation span/);
  assert.match(ui, /QMS reference only/);
  assert.match(svg, /Pipe Span Engineering Sketch/);
  assert.match(svg, /Governing span|Screening spacing/);
  assert.match(svg, /QMS|reference/i);
  assert.match(svg, /Wall/);
  assert.match(svg, /Load/);
});

test('renderMain passes actions to Pipe Span main view', () => {
  const render = read('pipetools/js/render.js');
  assert.match(render, /renderPipeSpanMain\(state, actions, pipeSpanSvg\)/);
});

test('Pipe Span parity styles are present', () => {
  const css = read('pipetools/pipetools-overrides.css');
  assert.match(css, /\.pipe-span-shell/);
  assert.match(css, /\.no-calculator-rail/);
  assert.match(css, /\.pipe-span-sketch/);
  assert.match(css, /\.pipe-span-console/);
});
