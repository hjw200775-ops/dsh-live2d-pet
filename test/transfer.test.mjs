import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transfer,shy,backAt} from '../src/runtime/defense.mjs';
test('no additional displacement for seated poses or planted feet',()=>{
 for(let t=0;t<2700;t+=10)for(const side of [-1,1]){
  const f=shy(t,side),sit=shy(t,side,1);
  for(const y of [2000,3020,3800,5100,6360,6750,7210]){
   assert.deepEqual(transfer(-250,y,sit),[0,0]);
   if(y>=6360)assert.deepEqual(transfer(250,y,f),[0,0]);
  }
 }
});
test('lateral loading follows turn, trailing knee follows hip',()=>{
 const f=t=>shy(t,1);
 assert(f(350).yaw===-1&&f(350).load<.6&&f(350).trail<f(350).load);
 assert(f(570).load===1&&f(570).trail<1);
 assert(f(650).trail===1&&f(650).load<1);
 assert(backAt(-280,3550,f(570))[1]<backAt(280,3550,f(570))[1]);
 assert(transfer(280,5000,f(650))[0]<transfer(-280,5000,f(650))[0]);
});
test('continuous waist, knees and hem through loading and release',()=>{
 for(const x of [-1250,-400,0,400,1250])for(const y of [2850,3040,3500,4200,5050,5950]){
 let prev=[0,0];
 for(let t=0;t<2700;t+=5){
  const next=transfer(x,y,shy(t,1));
  assert(Math.hypot(next[0]-prev[0],next[1]-prev[1])<7);
  prev=next;
 }
 assert(prev.every(v=>Math.abs(v)<1e-6));
 }
});
