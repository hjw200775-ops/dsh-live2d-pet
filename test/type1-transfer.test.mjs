import test from 'node:test';
import assert from 'node:assert/strict';
import {armFrame,fitShape} from '../src/runtime/retarget.mjs';
import {shyTransfer} from '../src/runtime/retarget.mjs';
import {swayAngle} from '../src/runtime/sway-arc.mjs';
test('type 1 shy shift follows the neck laterally without adding vertical lift',()=>{
 for(const seat of [0,.5,1])for(const body of [-1,-.3,0,.3,1]){
   const f={time:510,body,seat},chin=60*body/3749,root=-55*body/3749;
   const {x,y}=shyTransfer(f,root,chin);
   assert.ok(Math.abs((chin+x-root)*3749+10)<1e-7);
   assert.ok(Math.abs(x*Math.sin(swayAngle(f))+y*Math.cos(swayAngle(f)))<1e-8);
   for(const time of [0,2350,2449])assert.equal(Math.abs(shyTransfer({...f,time},root,chin).x),0);
   assert.equal(shyTransfer({...f,releaseWeight:.5},root,chin).x,x*.5);
 }
});
test('type 1 wrist turns independently, while sleeve cap stays on the upper arm',()=>{
 for(const side of ['left','right']){
   const fit=fitShape('type1'),sign=side==='left'?1:-1;
   const pose=(n,elbow,hand)=>{
     const move=armFrame(fit,side,Array.from({length:3},()=>({x:0,y:0})),1,{idleJoint:true,upper:.7,elbow,hand});
     const out=[];move(-sign*.18,.25,3550,out,0,n);return out;
   };
   for(const n of side==='left'?[254,257,267,100]:[250,253,258,84])assert.deepEqual(pose(n,.3,0),pose(n,1.6,.25));
   const cuff=side==='left'?96:79,palm=side==='left'?90:73;
   assert.deepEqual(pose(cuff,1,0),pose(cuff,1,.3));
   assert.notDeepEqual(pose(palm,1,0),pose(palm,1,.3));
 }
});

test('seated entry carries the starting offset into the sway, with no change on ground',()=>{
 const u=3749, start=-28/u
 const seq=[[0,12,-6],[44,11,-4],[84,14,-1],[119,20,4],[159,29,11],[230,41,24],[330,50,40],[400,57,46]]
 let last=-Infinity
 for(const [time,c,b] of seq){
  const f={time,body:-.5,seat:1}
  const {x,y}=shyTransfer(f,b/u,c/u,start)
  const actual=c+x*u
  assert.ok(actual>=last-1e-6)
  last=actual
  assert.ok(Math.abs(x*Math.sin(swayAngle(f))+y*Math.cos(swayAngle(f)))<1e-8)
  const ground={...f,seat:0}
  assert.deepEqual(shyTransfer(ground,b/u,c/u,start),shyTransfer(ground,b/u,c/u))
  if(time===400)assert.deepEqual(shyTransfer(f,b/u,c/u,start),shyTransfer(f,b/u,c/u))
  if(!time)assert.ok(Math.abs(x)<1e-8)
  assert.equal(shyTransfer({...f,releaseWeight:.5},b/u,c/u,start).x,x*.5)
 }
})
