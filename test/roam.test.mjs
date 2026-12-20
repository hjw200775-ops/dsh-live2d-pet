import test from 'node:test';
import assert from 'node:assert/strict';
import {struggle} from '../src/runtime/perch.mjs';
import {seatPose} from '../src/runtime/seat.mjs';
test('hold blends without accumulating joint offsets or exceeding their ranges',()=>{
 for(let i=0;i<600;i++){
  const t=i/60,g=Math.sin(t)**2;
  const p=struggle(seatPose(t,1-g,1-g),t,g,Math.sin(t),1);
  for(const [id,v] of Object.entries(p)){
   assert(Number.isFinite(v));
   if(/Hip|Knee|Ankle|Pelvis|Skirt/.test(id))assert(Math.abs(v)<=1);
  }
 }
});
test('release returns hip and skirt control to the seated motion',()=>{
 const p=seatPose(3,1,1),q=struggle({...p},3,0,0,0);
 for(const id of Object.keys(p))assert.equal(q[id],p[id]);
});
