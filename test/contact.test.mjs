import test from 'node:test';
import assert from 'node:assert/strict';
import {preserve,contact,landingSpan} from '../src/runtime/contact.mjs';
import {dragStep} from '../src/runtime/lift.mjs';

test('preserve winding of thin triangles in both directions without changing the index list',()=>{
 for(const sign of [1,-1]){
   const idx=[0,1,2],rest=new Float32Array([0,0,1,0,.5,sign*.000001]);
   const solve=preserve(rest,idx);
   const v=rest.slice();v[5]*=-1;
   solve(v);
   assert.ok(sign*((v[2]-v[0])*(v[5]-v[1])-(v[4]-v[0])*(v[3]-v[1]))>0);
   const neutral=rest.slice();solve(neutral);
   assert.deepEqual(neutral,rest);
   assert.deepEqual(idx,[0,1,2]);
 }
});

test('cuff and fingertip follow the same hair clearance, then reset',()=>{
 const point=(x,y)=>new Float32Array([x/3749,(3848.5-y)/3749]);
 const v=[point(-735,1400),point(-750,1420),point(920,1400),point(-450,2370)];
 const core={_model:{drawables:{ids:[530,520,521,536].map(n=>'ArtMeshLayer'+n),vertexPositions:v,indices:v.map(()=>[])}},getDrawableVertices:i=>v[i]};
 const tip=point(-800,1400);
 const reset=contact(core,{_model:{drawables:{ids:['ArtMesh261'],vertexPositions:[tip],opacities:[1]}}});
 const delta=i=>core.getDrawableVertices(i)[0]-v[i][0];
 assert.ok(delta(0)<0);
 assert.ok(Math.abs(delta(0)-delta(1))<1e-6);
 assert.equal(delta(2),0);assert.equal(delta(3),0);
 tip[0]=-.15;v[0][0]=-.3;v[1][0]=-.3;
 reset();assert.equal(delta(0),0);
});

test('release may straddle aligned negative-coordinate monitors but not gaps or uneven floors',()=>{
 const center={x:0,y:0,width:1280,height:1440};
 const second={...center,x:-1280};
 const left={...second,x:-2560};
 assert.deepEqual(landingSpan(center,[left,second,center],470),{...center,x:-2560,width:3840});
 for(const d of [left,{...second,height:1080},{...second,y:1200,height:240}]){
   assert.deepEqual(landingSpan(center,[center,d],470),center);
 }
 const displays=[second,center],b={x:-355,y:100,width:263,height:470};
 for(const dir of [1,-1]){
   for(let j=0;j<=56;j++){
     const x=(j-28)*10*dir;
     Object.assign(b,dragStep(b,{x,y:335},{x:75,y:235},.016,displays[+(x>=0)],displays,true));
     assert.equal(b.x,x-75);
   }
 }
});
