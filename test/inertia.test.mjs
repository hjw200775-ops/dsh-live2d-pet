import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shy,springStep} from '../src/runtime/defense.mjs';
test('head, roll, thorax and waist peak separately after the shrug',()=>{
 for(const seat of [0,1])for(const side of [1,-1]){
 const frames=Array.from({length:1001},(_,i)=>shy(i,side,seat));
 const peaks=['shrink','turn','roll','yaw','waist'].map(k=>{
  const a=frames.map(f=>Math.abs(f[k]));
  assert(a.every(Number.isFinite));
  return a.indexOf(Math.max(...a));
 });
 assert(peaks.every((t,i)=>!i||t-peaks[i-1]>=35));
 const f=frames[760];
 assert(side*f.turn>0&&side*f.yaw<-.4&&side*f.waist<-.8);
 }
});
test('frame rate independent damped response and neutral exit',()=>{
 for(const t of [0,32,310,615,770,1050,1480,1760,2099]){
  const f=shy(t,1);shy(50,-1);assert.deepEqual(f,shy(t,1));
  assert.equal(f.roll,-shy(t,-1).roll);
 }
 for(const k of ['turn','roll','pitch','waist','yaw','lean','shrink','recoil'])assert(Math.abs(shy(2101,1)[k])<1e-7);
 assert.equal(springStep(-3,200,.9),0);
 assert.equal(springStep(200,200,.9),1);
 assert(springStep(400,200,.9)<1);
});
