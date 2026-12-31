import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {renderIsoCanvasLabels as reference} from './fixtures/iso-performance/reference-labels.js';
import {renderIsoCanvasLabels as optimized} from '../pipetools/js/iso3d/isoCanvasLabels.js';
import {isoDownstreamCatalogTargets as indexed} from '../pipetools/js/iso3d/isoCatalogContext.js';
const root=new URL('../',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
test('five shared modules and four explicit PTS-only UI overrides match pinned SHA256',()=>{
 const m=JSON.parse(readFileSync(new URL('docs/iso-draw/shared-performance-core.json',root),'utf8'));
 assert.equal(m.schema,'iso-draw/shared-performance-core-v1');assert.equal(m.files.length,9);
 assert.equal(new Set(m.files.map(f=>f.path)).size,9);
 const edition=JSON.parse(readFileSync(new URL('docs/iso-draw/model-edition-overrides.json',root),'utf8'));
 assert.equal(edition.schema,'iso-draw/model-edition-overrides-v1');assert.equal(edition.baseSharedVersion,m.version);
 assert.equal(edition.files.length,4);const overrides=new Map(edition.files.map(f=>[f.path,f]));
 assert.deepEqual([...overrides.keys()].sort(),['pipetools/js/iso3d/isoCanvasHandlers.js','pipetools/js/iso3d/isoCanvasRenderer.js','pipetools/js/iso3d/isoSpecPickerDrawer.js','pipetools/js/iso3d/ui.js']);
 for(const f of m.files){
   const override=overrides.get(f.path);if(override)assert.equal(override.sharedSha256,f.sha256);
   assert.equal(hash(readFileSync(new URL(f.path,root))),override?override.modelOnlySha256:f.sha256,f.path);
 }
});
test('indexed labels retain exact reference SVG, hit order, prioritization and all collision boxes',()=>{
 let seed=197;const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
 for(const [n,width,height] of [[10,390,240],[1000,390,240],[2000,1440,900],[10000,984,620],[50000,1440,900]]){
  const view={width,height};
  const nodes=Array.from({length:2*n},()=>({x:(rng()-.2)*width*1.5,y:(rng()-.2)*height*1.5}));
  nodes.push({x:-1e12,y:1e12},{x:width+9,y:height},{x:0,y:0},{x:32,y:32},{x:64,y:64});
  const labels=Array.from({length:n},(_,i)=>({id:'S'+i,x:nodes[i*2].x,y:nodes[i*2].y-15,anchorY:nodes[i*2].y,text:'Pipe '+i+' · 1.10 m',priority:i%53===0?5:i%17===0?3:0,hit:i%2?'length':'segment'}));
  assert.deepEqual(optimized(labels,view,nodes),reference(labels,view,nodes),n+' labels');
 }
 const nodes=Array.from({length:1000},(_,i)=>({x:15*i,y:0}));nodes.push({x:Infinity,y:NaN});
 const a=[{id:'one',x:64,y:64,text:'one',priority:5,hit:'nodeLabel'}];
 assert.deepEqual(optimized(a,{width:300,height:200},nodes),reference(a,{width:300,height:200},nodes));
});
const edge=(id,a,b,lock=false)=>({id,startNodeId:a,endNodeId:b,meta:{manualLock:lock}});
// Independent baseline: source-order BFS by explicit edge scan; locked edges are traversed, not output.
function oracle(segments,sourceId){
 const source=segments.find(x=>x.id===sourceId);if(!source)return [];
 const queue=[source],seen=new Set([sourceId]),out=[];
 for(let i=0;i<queue.length;i++)for(const s of segments){
  if(seen.has(s.id)||s.startNodeId!==queue[i].endNodeId)continue;
  seen.add(s.id);queue.push(s);if(s.meta?.manualLock!==true)out.push(s.id);
 }
 return out;
}
test('directed catalogue graph preserves source-order, locks, duplicate identities and cycles',()=>{
 const scenarios=[
 [edge('S','A','B'),edge('R','B','C'),edge('L','B','D',true),edge('C','C','E'),edge('F','D','E'),edge('G','E','A')],
 [edge('S','A','B'),edge('X','B','C'),edge('X','B','D'),edge('C','C','E'),edge('D','D','F')],
 [edge('S','A','B'),edge('P','B','C'),edge('Q','B','C'),edge('R','C','B'),edge('T','C','D')],
 [edge('S',0,-0),edge('N',NaN,0),edge('A',0,undefined),edge('B',undefined,null),edge('C',null,NaN)],[],[edge('S','A','B',true)]];
 let seed=159157;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 for(let k=0;k<100;k++){const m=40+Math.floor(rng()*100),v=2+Math.floor(rng()*35),s=[];for(let i=0;i<m;i++)s.push(edge('S'+Math.floor(rng()*m),Math.floor(rng()*v),Math.floor(rng()*v),rng()<.3));scenarios.push(s);}
 for(const segments of scenarios)for(const id of [...segments.map(x=>x.id),'MISSING'])assert.deepEqual(indexed({segments},id),oracle(segments,id));
 const chain=Array.from({length:50000},(_,i)=>edge('S'+i,'N'+i,'N'+(i+1),i%7===0));
 const expected=chain.slice(1).filter((_,i)=>(i+1)%7!==0).map(s=>s.id);
 assert.deepEqual(indexed({segments:chain},'S0'),expected);
 chain[1].startNodeId='OFFCHAIN';assert.deepEqual(indexed({segments:chain},'S0'),[]);
});
