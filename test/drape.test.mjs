import test from 'node:test';
import assert from 'node:assert/strict';
import {secondary,drapeMesh} from '../src/runtime/drape.mjs';
import {landing} from '../src/runtime/landing.mjs';
import {chainState,advanceChain} from '../src/runtime/strand-chain.mjs';

test('waist leads hips and hem, and recovery survives rapid reversal and a missed frame',()=>{
 for(const hz of [30,60,144]){
   const step=secondary(),hair=chainState();
   let prev=step(1/hz,.16,0,0,1,0);
   assert.ok(prev.waist>prev.hip&&prev.hip>prev.hem&&prev.hem>0);
   for(let i=0;i<hz*5;i++){
     const held=i<hz*2,sign=held?Math.sign(Math.sin(19*i/hz)):0;
     const dt=i%17===0?.05:1/hz;
     const hit=landing(0,450,Math.max(0,i/hz-1.4),0);
     const now=step(dt,.17*sign,sign,sign,+held,hit.squash);
     // Recoil is a force. Measure the displacement of the simulated tip.
     const last=hair.x[4];
     advanceChain(hair,dt,{x:-sign,y:0,recoil:now.recoil,impact:now.pleat},17);
     assert.ok(Math.abs(hair.x[4]-last)<=dt*1250+1e-6);
     for(const key of Object.keys(now)){
       assert.ok(Math.abs(now[key])<=1);
       if(key!=='recoil')assert.ok(Math.abs(now[key]-prev[key])<=dt*18);
     }
     prev=now;
   }
   assert.ok(Object.values(prev).every(x=>Math.abs(x)<.0001));
 }
});

test('rear hair flicks back twice with shrinking amplitude and comes to rest',()=>{
 for(const fps of [30,60,144]){
   const step=secondary(),s=chainState();
   let initial=0,back=0,second=0;
   for(let i=0;i<fps*4;i++){
     const g=+(i<fps*.25);
     const {recoil}=step(1/fps,.16*g,.8*g,g,g,0);
     advanceChain(s,1/fps,{x:0,y:0,recoil},17);
     if(i/fps<.32)initial=Math.max(initial,s.x[4]);
     else if(i/fps<.63)back=Math.min(back,s.x[4]);
     else second=Math.max(second,s.x[4]);
   }
   assert.ok(initial>65&&initial<85&&initial>-back&&-back>second&&second>15);
   assert.ok(s.x.every(v=>Math.abs(v)<.001));
 }
});

test('apron and belt share a seam and shoes and collar remain fixed',()=>{
 const ids=[334,414,429,478,291,509].map(n=>'ArtMeshLayer'+n);
 const vertexPositions=ids.map(()=>Float32Array.from([207,207,207,207].flatMap((x,i)=>[x/3749,(3848.5-[2180,3040,5600,6950][i])/3749])));
 const core={_model:{drawables:{ids,vertexPositions,indices:ids.map(()=>[])}},getDrawableVertices:i=>vertexPositions[i]};
 const drape=drapeMesh(core);
 drape({waist:.8,hip:.6,hem:-.4,pleat:.9});
 const v=core.getDrawableVertices(1);
 assert.deepEqual(v.slice(2,4),core.getDrawableVertices(0).slice(2,4));
 assert.deepEqual(v,core.getDrawableVertices(2));
 assert.notEqual(v[4],vertexPositions[1][4]);
 assert.equal(core.getDrawableVertices(4)[0],vertexPositions[4][0]);
 assert.equal(core.getDrawableVertices(3)[6],vertexPositions[3][6]);
 assert.equal(core.getDrawableVertices(5),vertexPositions[5]);
 drape(null);
 assert.deepEqual(core.getDrawableVertices(1),vertexPositions[1]);
});
