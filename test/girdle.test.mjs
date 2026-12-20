import test from 'node:test';
import assert from 'node:assert/strict';
import {displacement,shoulderLoad,materialPoint} from '../src/runtime/girdle.mjs';
import {jointMotion} from '../src/runtime/joints.mjs';
import {bearing} from '../src/runtime/wrist.mjs';

test('clavicle rises toward the loaded arm, counterbalances and fades before the waist',()=>{
 const left=shoulderLoad(1,1,2),right=shoulderLoad(-1,-1,2);
 const near=displacement(-415,2180,left),far=displacement(415,2180,left);
 assert.ok(near.y<-140&&far.y>0);
 assert.ok(displacement(0,1990,left).y>near.y);
 for(let y=1500;y<3100;y+=20)for(let x=-500;x<=500;x+=50){
   const a=displacement(x,y,left),b=displacement(-x,y,right);
   assert.ok(Math.abs(a.x+b.x)+Math.abs(a.y-b.y)<1e-6);
   if(y>3000)assert.equal(Math.hypot(a.x,a.y),0);
 }
});
test('head suspension lowers both shoulders relative to the collar',()=>{
 const state=shoulderLoad(0,0,0,1,0);
 assert.ok(displacement(-415,2180,state).y>displacement(0,1990,state).y);
 assert.equal(displacement(-415,2180,state).y,displacement(415,2180,state).y);
});
test('shoulder settles continuously after fast reversals and release',()=>{
 for(const fps of [30,60,144]){
   const lift=bearing(),step=jointMotion();
   let last=0;
   for(let i=0;i<fps*4;i++){
     const dt=1/fps,a=lift(dt,i<2*fps?1:0);
     const q=step(dt,a,Math.sin(19*i*dt),0);
     const y=displacement(-415,2180,shoulderLoad(q.side,a,q.upper)).y;
     assert.ok(Math.abs(y-last)*fps<2000);
     last=y;
   }
   assert.ok(Math.abs(last)<.01);
 }
});
test('shoulder samples follow the same triangle after translation and shear',()=>{
 const v=new Float32Array([0,0,1,0,0,1]);
 const core={_model:{drawables:{ids:['ArtMeshLayer42'],vertexPositions:[v],indices:[[0,1,2]]}},getDrawableVertices:()=>v};
 const at=materialPoint(core,42,3749*.25,3848.5-3749*.25);
 v.set([1,1,2,1,2,2]);
 assert.deepEqual(at(),[3749*1.5,3848.5-3749*1.25]);
});
