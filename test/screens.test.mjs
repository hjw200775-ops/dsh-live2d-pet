import test from 'node:test';
import assert from 'node:assert/strict';
import {logicalPoint,physicalPoint,displayAt,rebase,windowSeat,neighbors,followSeat,outsideDesktop} from '../src/runtime/screens.mjs';
import {anchor} from '../src/runtime/perch.mjs';
import {dragStep} from '../src/runtime/lift.mjs';
import {locks} from '../src/runtime/locks.mjs';

function monitor(id,x,y,width,height,scaleFactor=1){
 const bounds={x,y,width:Math.round(width/scaleFactor),height:Math.round(height/scaleFactor)};
 return {id,bounds,workArea:{...bounds},physical:{x,y},scaleFactor};
}
const offset={x:188,y:235};
for(const scale of [1,1.25,1.5,1.75,2]){
 test('physical wrist and window contact survive '+scale*100+'% scaling',()=>{
   const left=monitor(1,0,0,2560,1600,1.5),right=monitor(2,2560,0,3840,2160,scale);
   const list=[left,right];
   let bound={x:0,y:0,width:263,height:470},from=left;
   const start=logicalPoint({x:2350,y:735},left);
   bound.x=start.x-offset.x;bound.y=start.y-offset.y;
   for(const sign of [1,-1]){
     for(let i=0;i<=42;i++){
       const raw={x:2560+sign*(i-21)*10,y:735},to=displayAt(raw,list);
       const p=logicalPoint(raw,to),prior=rebase(bound,offset,from,to);
       const next=dragStep(prior,p,offset,.016,to.workArea,neighbors(to,list),true);
       Object.assign(bound,next);
       const wrist=physicalPoint({x:bound.x+offset.x,y:bound.y+offset.y},to);
       assert.ok(Math.hypot(wrist.x-raw.x,wrist.y-raw.y)<=scale*.72);
       assert.equal(outsideDesktop(bound,to,list),false);
       from=to;
     }
   }
   const seat=windowSeat({x:2200,y:620,width:900,height:550},list,anchor);
   assert.ok(seat);
   const foot=physicalPoint({x:seat.x+seat.width/2,y:seat.y+seat.height*.515},right);
   assert.ok(Math.hypot(foot.x-2686,foot.y-620)<2);
 });
}

test('negative and stacked displays, physical gaps and outer-edge detection',()=>{
 const d=monitor(1,0,0,2560,1440,1.25);
 const top=monitor(2,0,-1440,2560,1440,1.5);
 const west=monitor(3,-1920,0,1920,1080,1.5);
 const list=[d,top,west];
 assert.equal(displayAt({x:-6,y:500},list),west);
 assert.equal(displayAt({x:-6,y:-6},list),undefined);
 assert.equal(outsideDesktop({x:-100,y:320,width:260,height:470},d,list),false);
 assert.equal(outsideDesktop({x:-100,y:800,width:260,height:470},d,list),true);
 const p=logicalPoint({x:760,y:-1},top);
 const next=dragStep({x:p.x-offset.x,y:p.y-offset.y,width:263,height:470},p,offset,.016,top.workArea,neighbors(top,list),true);
 assert.ok(Math.abs(next.y+offset.y-p.y)<1);
});

test('moving ledge settles without overshooting',()=>{
 const goal={x:200,y:140,width:286,height:512};
 let seat={x:0,y:0,width:240,height:430};
 for(let j=0;j<100;j++){
   const next=followSeat(seat,goal,1/60);
   assert.ok(next.x>=seat.x&&next.x<=goal.x);
   seat=next;
 }
 assert.deepEqual(seat,goal);
});

test('three-section lock lags the root and recovers at different frame rates',()=>{
 for(const fps of [30,60,144]){
   const v=Float32Array.from([1850,2450,2940,3500].flatMap(y=>[-.23,(3848.5-y)/3749]));
   const body={_model:{drawables:{ids:[]}},getDrawableVertices(){}};
   const hair={_model:{drawables:{ids:['ArtMesh178'],renderOrders:[8],vertexPositions:[v],indices:[[]]}},getDrawableVertices:()=>v};
   const step=locks(body,hair,true);
   let max=0,rebound=false;
   for(let i=0;i<fps*4;i++){
     step(1/fps,{x:i<fps?1:0,y:0});
     const out=hair.getDrawableVertices(0);
     assert.equal(out[0],v[0]);
     assert.ok(out.every(Number.isFinite));
     max=Math.max(max,Math.abs(out[6]-v[6]));
     if(i>fps&&out[6]>v[6])rebound=true;
   }
   assert.ok(max>.008&&rebound);
   assert.ok(Math.abs(hair.getDrawableVertices(0)[6]-v[6])<1e-6);
 }
});
