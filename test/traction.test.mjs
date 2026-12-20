import test from 'node:test';
import assert from 'node:assert/strict';
import {traction,equilibrium,releasedHeight} from '../src/runtime/traction.mjs';
import {jointMotion} from '../src/runtime/joints.mjs';
import {suspension} from '../src/runtime/grab.mjs';
import {strokeLimit} from '../src/runtime/lift.mjs';
import {landing} from '../src/runtime/landing.mjs';

test('no suspended pose on press alone, lower body lags on lift and unload',()=>{
 for(const fps of [30,60,144]){
   const pull=traction(),dt=1/fps;
   for(let i=0;i<fps;i++)assert.deepEqual(pull(dt,true,0,470,-1),{grip:0,legs:0,load:0});
   let s=pull(dt,true,430,470,-1);
   assert.ok(s.legs<s.grip&&s.legs>0&&s.load<0);
   for(let i=0;i<fps;i++)s=pull(dt,true,430,470,-1);
   assert.ok(s.legs>.99&&s.grip>.99&&s.load<-.99);
   const released=pull(dt,false,0,470,0);
   assert.ok(released.legs>released.grip&&released.grip>.8);
   const caught=pull(dt,true,400,470,0);
   assert.ok(caught.load<-.65&&caught.legs>.8);
   for(let i=0;i<fps*2;i++)s=pull(dt,false,0,470,0);
   assert.ok(Math.abs(s.load)+s.grip+s.legs<1e-6);
 }
});

test('handedness is symmetric and the torso follows actual arm extension through release',()=>{
 for(const hz of [30,60,144]){
   const traces=[];
   for(const sign of [-1,1]){
     const pull=traction(),axis=equilibrium(),joints=jointMotion(true),chain=suspension(),trace=[];
     let last=0;
     for(let i=0;i<hz*4;i++){
       const dt=1/hz,t=i*dt,held=t<2;
       const s=pull(dt,held,450,470,sign);
       const q=chain(dt,sign===1?'left':'right',s.grip,{x:0,y:0});
       const pose=axis(dt,joints(dt,s.load),s.load,q,0);
       assert.ok(Math.abs(pose.lean)<=.182&&Math.abs(pose.center)<=1);
       assert.ok(Math.abs(pose.lean-last)*hz<1.7);
       if(i===hz)assert.ok(pose.lean*sign>.15&&pose.center*sign>.98);
       if(i===hz*2)assert.ok(pose.center*sign>.9);
       last=pose.lean;trace.push(pose);
     }
     assert.ok(Math.abs(last)<.0001);
     traces.push(trace);
   }
   traces[0].forEach(({lean,center},i)=>{
     assert.ok(Math.abs(lean+traces[1][i].lean)<1e-6);
     assert.ok(Math.abs(center+traces[1][i].center)<1e-6);
   });
 }
});

test('inherited wrist offset after a second grab cannot reverse a falling body or jump at touch',()=>{
 for(const room of [0,5,38,170,408,570])for(const raw of [-12,0,8,92,164,200]){
   const offset=Math.min(room,raw);
   let prev=offset;
   for(let i=0;i<180;i++){
     const f=landing(0,room,i/120,0);
     const u=room?1-f.y/room:0;
     const y=f.y+releasedHeight(offset,room,u);
     assert.ok(y>=prev-1e-7&&y<=room+1e-7);
     if(f.y===room)assert.equal(y,room);
     prev=y;
   }
 }
});

test('rapid re-grabs with alternating wrists stay bounded across missed frames',()=>{
 const pull=traction(),axis=equilibrium(),joints=jointMotion(true);
 let prior=0;
 for(let i=0;i<1600;i++){
   const dt=i%11===0?.05:1/144,held=i%60<45,side=Math.floor(i/60)%2?1:-1;
   const {load}=pull(dt,held,365,470,side);
   const arm=joints(dt,load,Math.sign(Math.sin(i/5)),0);
   const {center,lean}=axis(dt,arm,load,{x:Math.sin(.22*i),angle:0},Math.sin(.12*i));
   assert.ok(Math.abs(center)<=1&&Math.abs(lean)<=.182);
   assert.ok(Math.abs(arm.upper*arm.side-prior)<8*dt);
   prior=arm.upper*arm.side;
 }
});

test('only a sustained straight stroke can bridge four merged desktop samples',()=>{
 const run=(x,y,dt,turn=false)=>{
   const cap=strokeLimit(true);
   const p=[{x:759,y:420},{x:848,y:409},{x:turn?750:941,y:397},{x:1035,y:386}];
   for(let i=1;i<4;i++)cap(p[i-1],p[i],.016);
   cap(p[3],p[3],.006);
   return cap(p[3],{x,y},dt);
 };
 assert.equal(run(1343,343,.06138),Math.hypot(308,43));
 assert.equal(run(1343,343,.06138,true),116);
 assert.equal(run(1343,343,.025),116);
 assert.equal(run(727,429,.06138),116);
 assert.equal(run(1343,343,.11),116);
 assert.equal(run(1435,343,.071),116);
});
