import test from 'node:test';import assert from 'node:assert/strict';
import {isoExplorerRecords,isoExplorerPage} from '../pipetools/js/iso3d/isoLeftExplorer.js';
import {isoContextPopupCommands} from '../pipetools/js/iso3d/isoContextPopup.js';
test('explorer preserves physical source identity; labels chord vs actual length',()=>{const doc={nodes:[{id:'N1',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N2',x:1000,y:0,z:0}],segments:[{id:'S1',type:'PIPE',startNodeId:'N1',endNodeId:'N2',diameter:114.3,thickness:6},{id:'F1',type:'ELBOW',startNodeId:'N1',endNodeId:'N2',meta:{arc:{}}}]};const raw=JSON.stringify(doc),r=isoExplorerRecords(doc);assert.equal(r.spans[0].id,'S1');assert.match(r.spans[0].detail,/1000 mm$/);assert.match(r.fittings[0].detail,/chord/);assert.equal(r.supports[0].id,'N1');assert.equal(JSON.stringify(doc),raw);});
test('50k explorer search yields exact selected row with bounded DOM page',()=>{const r=Array.from({length:50000},(_,i)=>({id:'S'+i,search:'s'+i}));assert.equal(isoExplorerPage(r,'',40,'S49999').rows.length,41);assert.equal(isoExplorerPage(r,'s49999',40,null).total,1);assert.equal(isoExplorerPage(r,'nonexistent',40,null).total,0);});
test('view-only context has no mutation and edit only offers preview for straight pipe',()=>{const seg={id:'S1',type:'PIPE'};const view=isoContextPopupCommands({editMode:false},{kind:'segment',seg});assert.deepEqual(view.map(x=>x.action),['spec','process']);const edit=isoContextPopupCommands({editMode:true},{kind:'segment',seg});assert.equal(edit.filter(x=>x.action.startsWith('insert:')).length,3);assert.equal(isoContextPopupCommands({editMode:true},{kind:'segment',seg:{...seg,meta:{arc:{}}}}).some(x=>x.action.startsWith('insert:')),false);});
import {renderIsoInspectorTabs} from '../pipetools/js/iso3d/isoInspectorLayout.js';
test('visible waterfall tab retains selected identity on wide and compact screens without changing active Supports',()=>{
  const html=renderIsoInspectorTabs('support','S1',0);
  assert.match(html, /iso-dtab-wide">Waterfall Properties \(S1\)<\/span><span class="iso-dtab-short">Spec \(S1\)/);
  assert.match(html, /class="iso-dtab active" data-iso-open="support"/);
  assert.doesNotMatch(renderIsoInspectorTabs('support',null,0), /\(S1\)/);
  assert.doesNotMatch(renderIsoInspectorTabs('support','<img>',0), /<img>/);
});
import {isoContextActionGroup,isoContextMenuMarkup} from '../pipetools/js/iso3d/isoContextPopup.js';
test('grouped menu preserves every native command, protects removal, and exposes explicit tie only in true-scale Edit',()=>{
 const doc={nodes:[{id:'N1',x:0,y:0,z:0}],segments:[]},hit={kind:'node',node:doc.nodes[0]};
 const commands=isoContextPopupCommands({editMode:true,doc,overlay:{nts:false}},hit);
 assert.equal(commands.filter(x=>x.action==='tie:node').length,1);
 assert.equal(isoContextActionGroup('tie:node'),1);assert.equal(isoContextActionGroup('remove'),5);
 assert.equal(isoContextPopupCommands({editMode:true,doc,overlay:{nts:true}},hit).some(x=>x.action==='tie:node'),false);
 assert.equal(isoContextPopupCommands({editMode:false,doc},hit).some(x=>x.action==='tie:node'),false);
 const markup=isoContextMenuMarkup(commands);for(const c of commands)assert.equal(markup.split('data-iso-context-action="'+c.action+'"').length,2);
 assert.match(markup,/role="group" aria-label="Restraints"/);assert.match(markup,/aria-hidden="true" focusable="false"/);
 assert.match(markup,/class="is-danger" data-iso-context-action="remove"/);
});
