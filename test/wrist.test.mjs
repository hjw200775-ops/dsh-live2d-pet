import test from 'node:test';
import assert from 'node:assert/strict';
import {phase,reaction,wristSide,bearing,shoulder} from '../src/runtime/wrist.mjs';

test('wrist requires the distal portion of an arm',()=>{
 const hit=(kind,y)=>wristSide({kind,point:()=>({y})});
 assert.equal(hit('left',3550),1);
 assert.equal(hit('right',3550),-1);
 assert.equal(hit('right',3000),0);
 assert.equal(hit('body',3600),0);
});

test('surprise, struggle and hurt form a continuous blend including blink and release',()=>{
 let prev;
 for(let i=0;i<1200;i++){
   const t=i/120,p={ParamEyeBallY:0},weights=Object.values(phase(t));
   assert.ok(weights.every(x=>x>=0&&x<=1));
   assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-8);
   reaction(p,t,1,1,0);
   if(prev)for(const id in p)assert.ok(Math.abs(p[id]-prev[id])<.025,id);
   assert.ok(p.ParamMouthOpenY>=0&&p.ParamMouthOpenY<=1);
   prev=p;
 }
 const p={ParamEyeBallY:0};
 reaction(p,8,1,0,1);assert.equal(p.ParamEyeLOpen,0);
 reaction(p,8,0,0,0);assert.equal(p.ParamEyeLOpen,1);
 assert.ok(Math.abs(p.ParamMouthOpenY)<1e-8);
});

test('wrist loading stays bounded through reversals at multiple frame rates',()=>{
 for(const fps of [30,60,144]){
   const step=bearing();let last=0;
   for(const side of [1,-1,0]){
     for(let i=0;i<fps;i++){
       const v=step(1/fps,side);
       assert.ok(Math.abs(v)<=1&&Math.abs(v-last)*fps<12);
       last=v;
     }
     assert.ok(Math.abs(last-side)<.001);
   }
 }
});

test('raising a wrist preserves cuff distances, free arm and reset',()=>{
 const v=Float32Array.from([-.25,.07,-.24,.065,-.27,.075]);
 const core={_model:{drawables:{ids:['ArtMeshLayer529','ArtMeshLayer521']}},getDrawableVertices:()=>v};
 const raise=shoulder(core),distance=a=>Math.hypot(a[2]-a[0],a[3]-a[1]);
 for(let n=1;n<=100;n++){
   raise(n/100,Math.sin(n));
   assert.ok(Math.abs(distance(core.getDrawableVertices(0))-distance(v))<1e-7);
   assert.equal(core.getDrawableVertices(1),v);
 }
 assert.ok(core.getDrawableVertices(0)[1]>v[1]+.45);
 raise(0);assert.equal(core.getDrawableVertices(0),v);
});
