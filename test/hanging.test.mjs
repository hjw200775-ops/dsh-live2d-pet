import test from 'node:test';
import assert from 'node:assert/strict';
import {hanging} from '../src/runtime/hanging.mjs';
import {jointMotion} from '../src/runtime/joints.mjs';
import {seatPose} from '../src/runtime/seat.mjs';
import {bearing} from '../src/runtime/wrist.mjs';

const neutral={x:0,y:0,leg:0,arm:0,hem:0};
test('wrist tension straightens the held elbow and leaves the other arm loose',()=>{
 for(const side of [-1,1]){
   const step=hanging();
   let state;
   for(let i=0;i<120;i++)state=step(seatPose(0,0,0),1/60,i/60,1,side,neutral);
   const [held,free]=side>0?[state.L,state.R]:[state.R,state.L];
   assert.equal(held.curl,0);
   assert.ok(free.curl>.03&&free.palm<0);
   assert.ok(state.pelvis*side>.2);
 }
});
test('leg inertia trails pelvis and ankle trails knee at lift',()=>{
 const step=hanging();
 const s=step(seatPose(0,0,0),1/60,0,1,1,neutral);
 assert.ok(s.pelvis>s.trail&&s.trail>0);
 assert.ok(s.L.bend>s.L.foot&&s.L.foot>0);
});
test('release retains momentum, dissipates and leaves seated motion intact',()=>{
 for(const fps of [30,60,144]){
   const dt=1/fps,step=hanging(),arm=jointMotion(true),lift=bearing();
   let last=0,state,j;
   for(let i=0;i<4*fps;i++){
     const g=Number(i<fps*2),a=lift(dt,g),w=g*Math.sin(i*dt*17);
     const pose=seatPose(1,0,0);
     state=step(pose,dt,i*dt,g,a,{...neutral,x:w,arm:w});
     j=arm(dt,a,w,.4*w);
     assert.ok(j.elbow>=0&&j.elbow<.7);
     assert.ok(Math.abs(j.upper-last)*fps<12);
     if(i===2*fps)assert.ok(state.L.bend>.2&&j.upper>1);
     last=j.upper;
   }
   assert.ok(Math.abs(j.upper)+Math.abs(state.trail)+Math.abs(state.R.palm)<.0001);
   const pose=seatPose(1,1,1),original={...pose};
   step(pose,dt,0,0,0,neutral);
   for(const key of Object.keys(original))assert.ok(Math.abs(pose[key]-original[key])<.0001);
 }
});
