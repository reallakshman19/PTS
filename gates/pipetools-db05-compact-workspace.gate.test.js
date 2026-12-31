import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pipeSpecFilterBar,bindPipeSpecFilterBar} from '../pipetools/js/pipespecDisclosure.js';

test('DB05 desktop compact filter summary preserves active criteria and escapes source labels',()=>{
 const old=globalThis.window;
 globalThis.window={matchMedia:()=>({matches:true})};
 try{
  const markup=pipeSpecFilterBar({filters:{component:'PIPE',nps:'6',schedule:'40S',standard:'<unsafe>',materialFamily:'SS'}});
  assert.match(markup,/aria-expanded="false"/);assert.match(markup,/Show filters/);
  assert.match(markup,/Schedule: 40S/);assert.match(markup,/NPS: 6/);assert.match(markup,/Material: SS/);
  assert.ok(markup.includes('&lt;unsafe&gt;'));assert.ok(!markup.includes('<unsafe>'));
 }finally{globalThis.window=old;}
});

test('DB05 accessible filter disclosure persists when the dashboard repaints',()=>{
 const old=globalThis.window;
 globalThis.window={matchMedia:()=>({matches:true,addEventListener(){}})};
 try{
  const makeButton=()=>({attributes:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this[k]=v;}});
  let button=makeButton();
  const elements={'.type-group':{},'.filter-strip':{},'.search-facet-groups':{}};
  const host={dataset:{},querySelector(s){return s==='[data-pipespec-filter-toggle]'?button:elements[s]??null;}};
  bindPipeSpecFilterBar(host);assert.equal(host.dataset.pipespecExpanded,'false');
  assert.equal(button.attributes['aria-controls'],'pipespec-type-options pipespec-config-options pipespec-search-options');
  button.click();assert.equal(host.dataset.pipespecExpanded,'true');assert.equal(button.attributes['aria-expanded'],'true');
  button=makeButton();bindPipeSpecFilterBar(host);assert.equal(button.attributes['aria-expanded'],'true');
  button.click();assert.equal(host.dataset.pipespecExpanded,'false');
 }finally{globalThis.window=old;}
});

test('DB05 key-table wrap is scoped to desktop PipeSpec; separate all-column and mobile modes retained',()=>{
 const css=readFileSync(new URL('../pipetools/pipespecWorkspace.css',import.meta.url),'utf8');
 const render=readFileSync(new URL('../pipetools/js/render.js',import.meta.url),'utf8');
 const table=readFileSync(new URL('../pipetools/js/pipespecTableView.js',import.meta.url),'utf8');
 assert.match(css,/#pipespec-workspace #table-frame table\.primary-cols\{table-layout:fixed/);
 assert.match(css,/@container\(max-width:440px\)/);
 assert.match(css,/data-field-label/);assert.match(css,/@media\(min-width:769px\)/);
 assert.match(render,/pipeSpecFilterBar\(state\)/);assert.match(render,/bindPipeSpecFilterBar\(host\)/);
 assert.match(table,/prefs\.showAllColumns \? 'all-cols' : 'primary-cols'/);
});
