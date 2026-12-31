import test from 'node:test';import assert from 'node:assert/strict';
import {resolveIsoPlaneDrag,isoDragPlaneError} from '../pipetools/js/iso3d/isoPlaneDrag.js';
import {screenDeltaToWorldAxis,createDefaultCamera,projectIsoPoint} from '../src/iso3d/isoCamera.js';
test('ordinary 3D snap remains byte-for-byte the same for all signed directions',()=>{
 const c=createDefaultCamera();for(let dx=-100;dx<=100;dx+=20)for(let dy=-100;dy<=100;dy+=20){const o={lockedAxis:'AUTO',stepMm:100,minScreenPx:6};assert.deepEqual(resolveIsoPlaneDrag(dx,dy,c,o,{from:[0,0,0]}).snap,screenDeltaToWorldAxis(dx,dy,c,o));}
});
test('each plane and signed in-plane direction uses current exact axis snap, out-of-plane lock refuses',()=>{
 const c=createDefaultCamera(),a=projectIsoPoint([0,0,0],c);
 for(const [plane,allowed,normal] of [['XY',[0,1],2],['XZ',[0,2],1],['YZ',[1,2],0]]){
  for(const i of allowed)for(const sign of [-1,1]){
   const b=[0,0,0];b[i]=sign*2000;const q=projectIsoPoint(b,c);const result=resolveIsoPlaneDrag(q.x-a.x,q.y-a.y,c,{lockedAxis:'AUTO',stepMm:100,minScreenPx:6},{from:[0,0,0],plane,elevationMm:0});
   assert.equal(result.snap.axis,(sign>0?'+':'-')+'XYZ'[i]);assert.equal(result.snap.lengthMm,2000);assert.equal(result.snap.delta3d[normal],0);
  }
  assert.match(isoDragPlaneError([0,0,0],'+'+'XYZ'[normal],plane,0),/normal/);
  assert.match(isoDragPlaneError([0,0,0],'AUTO',plane,100),/outside/);
 }
});
