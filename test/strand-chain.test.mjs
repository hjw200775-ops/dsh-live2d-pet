import test from 'node:test';
import assert from 'node:assert/strict';
import {chainState,advanceChain} from '../src/runtime/strand-chain.mjs';
import {locks} from '../src/runtime/locks.mjs';

test('five-section hair keeps side-local contact and fades after release',()=>{
 for(const fps of [30,60,144]){
   const state=chainState();
   state.force[4]=100;
   const step=()=>advanceChain(state,1/fps,{x:0,y:0},17);
   for(let i=0;i<fps;i++)step();
   assert.ok(state.x[4]>state.x[3]&&state.x[3]>state.x[2]);
   assert.equal(state.x[9],0);
   assert.ok(state.shade[3]>.05&&state.shade[3]<.09);
   assert.equal(state.shade[0],0);
   state.force.fill(0);
   let rebound=false;
   for(let i=0;i<fps*4;i++){
     step();
     if(state.x[4]<0)rebound=true;
   }
   assert.ok(rebound);
   assert.ok(state.x.every(v=>Math.abs(v)<.01));
   assert.ok(state.shade.every(v=>v<.001));
 }
});
test('rapid alternating input and stalled frames stay finite',()=>{
 const state=chainState();
 for(let i=0;i<1000;i++){
   state.force[i%10]=110*(i%2);
   advanceChain(state,i%12===0?.05:.008,{x:Math.sign(Math.sin(i)),y:Math.cos(i)},14+i%6);
   assert.ok(state.x.every(v=>Number.isFinite(v)&&Math.abs(v)<=142));
   assert.ok(state.lift.every(v=>v<=25));
 }
});
test('front face bypasses shade, repeated passes do not integrate twice',()=>{
 const v=Float32Array.from([1800,2500,3500].flatMap(y=>[-.25,(3848.5-y)/3749]));
 const hair={_model:{drawables:{ids:['ArtMesh178','ArtMesh106'],renderOrders:[8,408],vertexPositions:[v,v],indices:[[],[]]}},getDrawableVertices:()=>v};
 const body={_model:{drawables:{ids:[]}},getDrawableVertices(){}};
 const update=locks(body,hair,true,true);
 update(.016,{x:1,y:0});
 const a=hair.getDrawableVertices(0).slice();
 assert.deepEqual(hair.getDrawableVertices(0),a);
 assert.equal(a[0],v[0]);assert.notEqual(a[4],v[4]);
 assert.equal(hair.getDrawableVertices(1),v);
 assert.ok(!hair.lockShadows.has(1));
});
