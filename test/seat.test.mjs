import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoPose,seatPose} from '../src/runtime/seat.mjs';
test('seat clips return to the starting pose without a discontinuity',()=>{
 for(const [duration,pose] of [[8,demoPose],[4,t=>seatPose(t,1,1)]]){
  const first=pose(0),last=pose(duration);
  for(const key of Object.keys(first))assert(Math.abs(first[key]-last[key])<1e-6);
 }
});
test('seat transitions stay in range and retain ankle lag',()=>{
 let prev=demoPose(0);
 for(let i=1;i<=480;i++){
  const p=demoPose(i/60);
  for(const key of Object.keys(p)){
   assert(Number.isFinite(p[key]));
   assert(Math.abs(p[key]-prev[key])<.1);
  }
  assert(p.ParamSeat>=-1e-8&&p.ParamSeat<=1.000001);
  prev=p;
 }
 assert.notEqual(demoPose(3).ParamAnkleRollL,demoPose(3).ParamHipSwingL);
});
