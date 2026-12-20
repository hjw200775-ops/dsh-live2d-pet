import test from 'node:test';
import assert from 'node:assert/strict';
import {attention,blendBody,chase} from '../src/runtime/behavior.mjs';
import {seatPose} from '../src/runtime/seat.mjs';

test('greeting requires dwell, resets on grab, does not repeat on hover',()=>{
 const events=[],observe=attention(type=>events.push(type));
 const b={x:0,y:0,width:260,height:470};
 const sample=(n,state='ground',enabled=true)=>{
   let out;
   while(n--)out=observe(.01,state,{x:210,y:65},b,enabled);
   return out;
 };
 sample(40);assert.equal(events.length,0);
 assert.ok(sample(45).nod>.5);
 assert.equal(sample(1,'hold').nod,0);
 sample(1100,'sit');
 assert.deepEqual(events,['greet']);
 sample(210,'sit');
 assert.deepEqual(events,['greet','invite']);
 assert.ok(sample(1400,'sit',false).x<.001);
 assert.equal(events.length,2);
});
test('seat follows window snap without skipping intermediate positions',()=>{
 let b={x:-1400,y:130,width:263,height:470};
 const target={x:2010,y:24,width:190,height:340};
 for(let i=0;i<300;i++){
   const next=chase(b,target,.008);
   assert.ok(next.x>=b.x&&next.x-b.x<=22);
   assert.ok(Math.abs(next.height-b.height)<=3);
   b=next;
 }
 assert.deepEqual(b,target);
});
test('body signals fade and yield to suspension',()=>{
 const apply=blendBody(),signal={x:1,y:-1,nod:1,lean:1,bend:1};
 let last=0;
 for(let i=0;i<180;i++){
   const p={...seatPose(i/60,0,0),ParamEyeBallX:0};
   const v=apply(p,1/60,i<60?signal:{x:0,y:0},0);
   assert.ok(Math.abs(v-last)<.008);last=v;
 }
 assert.ok(last<.0001);
 assert.equal(apply(seatPose(0,0,0),.016,signal,1),0);
});
