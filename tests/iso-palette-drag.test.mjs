import test from 'node:test';import assert from 'node:assert/strict';import {isoPaletteDropIntent} from '../pipetools/js/iso3d/isoPaletteDrag.js';
const iso={editMode:true},segment={kind:'segment',seg:{id:'S1',type:'PIPE'}},node={kind:'node',node:{id:'N1'}};
test('palette only offers native guarded previews or support review',()=>{
 for(const type of ['VALVE','FLANGE','REDUCER'])assert.equal(isoPaletteDropIntent(iso,type,segment).kind,'inline');
 for(const type of ['ELBOW','TEE','OLET'])assert.equal(isoPaletteDropIntent(iso,type,node).kind,'node');
 assert.equal(isoPaletteDropIntent(iso,'SUPPORT',node).kind,'support');
});
test('view-only, wrong target, overlapping identity, rigid, arc and unknown sources are blocked',()=>{
 for(const [state,type,hit] of [[{editMode:false},'VALVE',segment],[iso,'SUPPORT',segment],[iso,'TEE',segment],[iso,'VALVE',node],[iso,'VALVE',{kind:'overlap',choices:[segment,node]}],[iso,'VALVE',{...segment,seg:{...segment.seg,type:'RIGID'}}],[iso,'VALVE',{...segment,seg:{...segment.seg,meta:{arc:{}}}}],[iso,'OTHER',node]])assert.equal(isoPaletteDropIntent(state,type,hit).ok,false);
});
