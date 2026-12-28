// node gates/cii-source-restraints.mjs path/to/BM_CII-R0.uxml
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {renderSupportSheetHtml} from '../pipetools/js/iso3d/isoSheets.js';
import {createInitialIso3dState} from '../pipetools/js/iso3d/state.js';
const doc=fromIsoUxmlXml(readFileSync(process.argv[2],'utf8'));
const snapshot=JSON.stringify(doc);
for(const node of doc.nodes){
  const html=renderSupportSheetHtml({...createInitialIso3dState(),doc:{...doc,selectedNodeId:node.id,selectedSegmentId:null}});
  const station=node.meta?.ciiStationId;
  if(['35','130'].includes(station)){
    assert.ok(html.includes('data-iso-native-restraint>CII '+station+' ·'));
    assert.match(html,/No active sketch restraint/);
    assert.ok(html.includes(station==='35'?'RESTRAINT X #2':'RESTRAINT Y- #15'));
  }else assert.doesNotMatch(html,/data-iso-native-restraint/);
}
assert.equal(doc.nodes.filter(n=>['35','130'].includes(n.meta?.ciiStationId)).length,2);
assert.equal(JSON.stringify(doc),snapshot);
console.log('Source-only rows and unchanged editor state verified');
