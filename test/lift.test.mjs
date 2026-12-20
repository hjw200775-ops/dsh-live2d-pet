import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragStep,inertia,liftPose} from '../src/runtime/lift.mjs';
for(const axis of ['x','y']){
 test('continuous dragging across '+axis+' seam in both directions',()=>{
  const d=[{x:0,y:0,width:1920,height:1080},{x:0,y:0,width:1280,height:1024}];
  d[1][axis]=-d[1][axis==='x'?'width':'height'];
  const offset={x:120,y:180};
  let b={x:380,y:320,width:263,height:470};
  for(const dir of [1,-1]){
    for(let i=0;i<=100;i++){
      const v=(500-i*10)*dir,p={x:500,y:500,[axis]:v};
      const next=dragStep(b,p,offset,.016,d[v<0?1:0],d);
      assert(Math.abs(next[axis]-b[axis])<=11);
      assert(Math.abs(next[axis]+offset[axis]-v)<6);
      Object.assign(b,next);
    }
  }
 });
}
test('large reversals bounded with stalled frames',()=>{
 const d={x:0,y:0,width:2560,height:1440};let b={x:500,y:0,width:263,height:470};
 for(let i=0;i<500;i++){
 const q=dragStep(b,{x:i%2?2450:120,y:920},{x:120,y:130},.04,d,[d]);
 assert(Math.hypot(q.x-b.x,q.y-b.y)<69);Object.assign(b,q);
 }
});
test('spring and arm poses bounded and settle after release',()=>{
 const spring=inertia();let motion;
 for(let i=0;i<480;i++){
  const u=i<240?Math.sign(Math.sin(i*.23)):0;
  motion=spring(1/60,u,-u);
  const pose=liftPose({ParamBodyAngleZ:0,ParamEyeBallX:0,ParamEyeLOpen:1,ParamEyeROpen:1},i/60,1,motion);
  assert(Math.abs(pose.ParamLiftArmL)<=1&&Math.abs(pose.ParamLiftArmR)<=1);
 }
 assert(Math.abs(motion.x)+Math.abs(motion.y)+motion.stress<.0001);
});

test('top edge follows the material grip instead of stopping at the viewport',()=>{
 const w={x:0,y:0,width:1600,height:1000};
 for(const offset of [84,155,233,251]){
   const b={x:200,y:100,width:263,height:470};
   for(let y=100+offset;y>=0;y--){
     Object.assign(b,dragStep(b,{x:300,y},{x:100,y:offset},.008,w,[w],true));
     assert.equal(b.y+offset,y);
   }
 }
});
