import test from 'node:test';
import assert from 'node:assert/strict';
import {shy,expression,fabricRelease,followBreath} from '../src/runtime/shy-sway.mjs';
test('R4-4 sway is bounded and returns to rest on both sides',()=>{
 for(const seat of [0,1]) for(const side of [-1,1]){
  for(let t=0;t<2450;t++){
   const f=shy(t,side,seat),p={};
   expression({speaking:false},p,f);
   assert.ok(Object.values(p).every(Number.isFinite));
   assert.ok(Math.abs(p.ParamTorsoX)<15 && Math.abs(p.ParamBodyAngleZ)<15);
   if(t>=1900)assert.ok(Math.abs(f.torso)<1e-6);
   if(t>=2220)assert.equal(f.caption,'');
  }
  assert.ok(shy(400,side,seat).torso*side<0);
  assert.ok(shy(1010,side,seat).torso*side>0);
  assert.equal(shy(2450,side,seat),undefined);
 }
});
test('shy expression preserves speaking mouth',()=>{
 const p={ParamMouthOpenY:.72,ParamMouthForm:.6};
 expression({speaking:true},p,shy(150,1,0));
 assert.equal(p.ParamMouthOpenY,.72);assert.equal(p.ParamMouthForm,.6);
});
test('R4-4i secondary movement decays after reversals',()=>{
 for(const seat of [false,true]) for(const side of [-1,1]){
  const frames=Array.from({length:2450},(_,t)=>shy(t,side,seat).cloth*.43);
  const peak=t=>Math.max(...frames.slice(t).map(Math.abs));
  assert(peak(0)>(seat?.221:.267) && peak(0)<.268);
  assert(Math.min(...frames.slice(400,560))<-.166);
  assert(peak(560)<.230 && peak(980)<.143 && peak(1400)<.077);
  assert.equal(peak(2445),0);
  const lag=t=>side*shy(t,side,seat).clothX;
  assert(lag(400)>0 && lag(480)>0 && lag(500)<0);
  assert(lag(1010)<0 && lag(1100)>0);
  assert(lag(1860)<0 && lag(2020)>0 && lag(2020)<.015);
  assert(frames[1860]>0 && frames[2180]>0 && peak(1860)<.027);
 }
});

test('R4-4i smooth onset and delayed lower fabric settle together',()=>{
 for(const seat of [0,1]) for(const side of [-1,1]){
  for(let t=1;t<2450;t++){
   const f=shy(t,side,seat),prev=shy(t-1,side,seat);
   assert(Math.abs(f.cloth-prev.cloth)*.43<.0033);
   assert(Math.abs(f.hemY-prev.hemY)*.43<.0032);
   assert(Math.abs(f.hemX-prev.hemX)<.0056);
   if(t>=2445)assert(!f.hemX&&!f.hemY);
  }
 }
});

test('R4-4i fabric starts with the torso and trails the first reversal',()=>{
 for(let t=0;t<=35;t++)assert(!shy(t,1).cloth);
 assert(shy(256,1).cloth>shy(256,1).hemY);
 assert(shy(450,1).cloth<0 && shy(450,1).hemY>0);
 assert(shy(610,1).cloth>shy(610,1).hemY);
});

test('R4-4i release keeps momentum and damps the last overshoot',()=>{
 for(const side of [-1,1])for(const seat of [0,1]){
  for(const key of ['cloth','hemY','clothX','hemX']){
   const values=Array.from({length:590},(_,i)=>shy(i+1860,side,seat)[key]);
   const peak=i=>Math.max(...values.slice(i).map(Math.abs));
   assert(peak(0)>0 && peak(0)<.07);
   assert(peak(370)<peak(0)*.18 && peak(410)<peak(0)*.12);
   assert(peak(500)<.0013);
   assert.equal(peak(585),0);
   assert(values.every((v,i)=>!i || Math.abs(v-values[i-1])<.0008));
  }
 }
});

test('R4-4m settles monotonically from each unchanged final crest',()=>{
 for(const seat of [0,1])for(const side of [-1,1]){
  for(const [key,t] of Object.entries({cloth:1911,hemY:1949,clothX:2074,hemX:2107})){
   const value=i=>shy(i,side,seat)[key]*(key.endsWith('X')?side:1);
   assert(value(t)>value(t-1));
   for(let i=t+1;i<=2445;i++)assert(value(i)>=0 && value(i)<=value(i-1));
   assert(value(2444)<1e-9);
   assert(!value(2445));
  }
 }
});

test('R4-4m extends visible decay without extending the gesture',()=>{
 for(const [key,peak,ms] of [['cloth',1911,332],['hemY',1949,309],['clothX',2074,253],['hemX',2107,232]]){
  const tenth=shy(peak,1)[key]/10;
  assert(shy(peak+ms-1,1)[key]>tenth);
  assert(shy(peak+ms,1)[key]<=tenth);
  assert(!shy(2449,1)[key]);
 }
 assert.equal(shy(2450,1),undefined);
});

test('R4-4m preserves acceleration across each crest and slows without a second surge',()=>{
 for(const [key,t] of Object.entries({cloth:1911,hemY:1949,clothX:2074,hemX:2107})){
  const f=i=>shy(i,1)[key];
  const bend=i=>2*f(i)-f(i-1)-f(i+1);
  assert(Math.abs(bend(t+1)/bend(t-1)-1)<.08);
  const speeds=Array.from({length:2445-t},(_,i)=>f(t+i)-f(t+i+1));
  const max=speeds.indexOf(Math.max(...speeds));
  for(let i=1;i<speeds.length;i++)assert(i<=max?speeds[i]>=speeds[i-1]:speeds[i]<=speeds[i-1]);
 }
});

test('R4-4n fabric sides settle progressively and mirror the direction',()=>{
 for(const seat of [0,1])for(const mix of [0,.5,1]){
  const read=(t,x,side=1)=>fabricRelease(shy(t,side,seat),mix,x);
  for(const x of [-1,-.5,0,.5,1]){
   let prev=read(1949,x);
   assert.equal(prev,read(1949,0));
   for(let t=1950;t<=2445;t++){
    const v=read(t,x);
    assert(v>=0&&v<=prev);
    assert.equal(v,read(t,-x,-1));
    prev=v;
   }
   assert.equal(prev,0);
  }
  assert(read(2160,-.8)>read(2160,0)&&read(2160,0)>read(2160,.8));
 }
});

test('R4-4o handoff tracks live respiration and never restarts or reverses',()=>{
 for(const seat of [0,1])for(let phase=0;phase<8;phase++){
  const tap={};
  let last=[1,1,1];
  for(let t=0;t<2450;t+=5){
   const f=shy(t,1,seat),base=f.cloth;
   followBreath(f,tap,.48+.37*Math.sin(t*Math.PI/2000+phase*Math.PI/4));
   if(t<=1949||t>=2445){assert.equal(f.cloth,base);continue;}
   assert(Math.abs(f.releaseTime-t)<=42);
   const row=[-1,0,1].map(x=>fabricRelease(f,.5,x));
   assert(row.every((v,i)=>v>=0&&v<=last[i]));
   last=row;
   if(t===2200&&phase%4===0)assert((phase===0?1:-1)*(f.releaseTime-t)>35);
  }
 }
});
