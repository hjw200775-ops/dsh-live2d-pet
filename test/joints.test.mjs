import test from 'node:test';
import assert from 'node:assert/strict';
import {jointMotion,articulate,swing} from '../src/runtime/joints.mjs';
import {dragStep} from '../src/runtime/lift.mjs';
import {bearing} from '../src/runtime/wrist.mjs';

test('sampled cursor reversals track directly and large pointer jumps stay bounded',()=>{
 const work={x:0,y:0,width:2560,height:1440},offset={x:75,y:235};
 const b={x:1000,y:400,width:263,height:470};
 for(let i=0;i<240;i++){
   const x=Math.round(1000+300*Math.sin(i*.31));
   Object.assign(b,dragStep(b,{x:x+75,y:635},offset,.015,work,[work],true));
   assert.equal(b.x,x);
 }
 const p=dragStep(b,{x:2200,y:1350},offset,.04,work,[work],true);
 assert.ok(Math.hypot(p.x-b.x,p.y-b.y)<117);
});

test('elbow and wrist respond independently, torso swings back and settles',()=>{
 for(const fps of [30,60,144])for(const side of [-1,1]){
   const model=jointMotion(),pendulum=swing(),lift=bearing();
   let min=0,prev=0,angle,pose;
   for(let i=0;i<fps*4;i++){
     const dt=1/fps,t=i*dt,v=t<2?Math.sin(22*t):0;
     const load=lift(dt,t<2?side:0);
     pose=model(dt,load,v,Math.sin(t*6));
     angle=pendulum(dt,load,v);
     assert.ok(Math.abs(angle-prev)*fps<3);
     prev=angle;
     if(i===fps)assert.ok(pose.elbow>.1&&pose.hand<0);
     if(t>2)min=Math.min(min,angle*side);
   }
   assert.ok(min<-.005);
   assert.ok(Math.abs(angle)+Math.abs(pose.upper)+Math.abs(pose.elbow)+Math.abs(pose.hand)<.001);
 }
});

test('left and right deform symmetrically, with a stationary upper arm under wrist rotation',()=>{
 const vertices=[[-450,2300],[-650,2900],[-950,3600],[-1000,3890]];
 const data=[1,-1].map(side=>Float32Array.from(vertices.flatMap(([x,y])=>[side*x/3749,(3848.5-y)/3749])));
 const core={_model:{drawables:{ids:['ArtMeshLayer529','ArtMeshLayer521']}},getDrawableVertices:i=>data[i]};
 const apply=articulate(core);
 function bend(side,hand){
   apply(side,{side,upper:1.85,elbow:.44,hand});
   return core.getDrawableVertices(side===1?0:1).slice();
 }
 const left=bend(1,-.3),right=bend(-1,-.3),neutral=bend(1,0);
 for(let i=0;i<left.length;i+=2){
   assert.ok(Math.abs(left[i]+right[i])+Math.abs(left[i+1]-right[i+1])<1e-6);
 }
 assert.deepEqual(left.slice(0,4),neutral.slice(0,4));
 assert.notDeepEqual(left.slice(-2),neutral.slice(-2));
 apply(0);assert.equal(core.getDrawableVertices(0),data[0]);
});
