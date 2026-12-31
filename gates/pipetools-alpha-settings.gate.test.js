import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseNumericDefault} from '../pipetools/js/settings/numericDefaults.js';
import {resetSettings,saveSettings,loadSettings,parseSettingsJson} from '../pipetools/js/settings/settingsStore.js';
function storage(){const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
test('ST-01: missing friction is not explicit zero and cannot replace an existing value',()=>{
 const s=storage();resetSettings(s);
 saveSettings({bundleDefaults:{frictionFactor:0.42}},s);
 for(const v of ['',null,'  ',undefined,false,NaN,-0.01,'missing']){
  assert.equal(parseNumericDefault('bundleDefaults','frictionFactor',v).ok,false);
  assert.equal(saveSettings({bundleDefaults:{frictionFactor:v}},s).bundleDefaults.frictionFactor,0.42);
 }
 assert.equal(saveSettings({bundleDefaults:{frictionFactor:0}},s).bundleDefaults.frictionFactor,0);
 assert.equal(loadSettings(s).bundleDefaults.frictionFactor,0);
});
test('ST-02: invalid engineering defaults cannot erase a prior valid value; valid negative ambient temperature allowed',()=>{
 const s=storage();resetSettings(s);
 saveSettings({bundleDefaults:{rackPipeDensityKgM3:8000,freqFactorC:3}},s);
 for(const v of [0,-12,'',null]){
  const out=saveSettings({bundleDefaults:{rackPipeDensityKgM3:v,freqFactorC:v}},s);
  assert.equal(out.bundleDefaults.rackPipeDensityKgM3,8000);
  assert.equal(out.bundleDefaults.freqFactorC,3);
 }
 assert.equal(saveSettings({bundleDefaults:{ambientTemp:-20}},s).bundleDefaults.ambientTemp,-20);
 assert.equal(parseSettingsJson('{"bundleDefaults":{"frictionFactor":null}}').bundleDefaults.frictionFactor,0.3);
});
