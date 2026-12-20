import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shy,backAt,ribProjection} from '../src/runtime/defense.mjs';
test('both sides use mirrored projections and ordered cross sections',()=>{
 for(const seat of [0,1])for(let t=0;t<2700;t+=25){
  const l=shy(t,1,seat),r=shy(t,-1,seat);
  for(let y=1900;y<=3500;y+=50){
   let prev=-Infinity;
   for(let x=-540;x<=540;x+=30){
    const [a,b]=backAt(x,y,l),[c,d]=backAt(-x,y,r);
    assert(Math.abs(a+c)+Math.abs(b-d)<1e-6);
    assert(x+a>prev);prev=x+a;
   }
  }
 }
});
test('new projection releases with arm support and leaves legs fixed',()=>{
 for(const seat of [0,1])for(const t of [0,1750,1990,2699]){
  for(const y of [1900,2200,2700,3200,4000])assert(ribProjection(400,y,shy(t,1,seat)).every(v=>Math.abs(v)<1e-6));
 }
});
test('centre seam moves relative to shoulders on a turn',()=>{
 for(const seat of [0,1]){
 const f=shy(400,1,seat),x=u=>ribProjection(u,2300,f)[0];
 assert(x(0)-(x(-405)+x(405))/2<-40);
 }
});
