import test from 'node:test';
import assert from 'node:assert/strict';
import {grab,recatch,suspension} from '../src/runtime/grab.mjs';
import {wristSide} from '../src/runtime/wrist.mjs';
import {pairedMotion} from '../src/runtime/joints.mjs';

test('raised cuff keeps its material identity above the face',()=>{
 const tri=y=>[-.1,y,.1,y,0,y-.1];
 const v=tri(.72);
 const drawables={count:1,ids:['ArtMeshLayer535'],opacities:[1],renderOrders:[35],
   indices:[[0,1,2]],vertexPositions:[tri(.10)]};
 const body={_model:{drawables},getDrawableVertices:()=>v};
 const face={_model:{drawables:{count:0}}};
 const binding=grab(body,1874.5,1300,face);
 assert.equal(wristSide(binding),1);
 for(let i=1;i<v.length;i+=2)v[i]-=.02;
 assert.ok(Math.abs(binding.point().y-1374.98)<1e-6);
 drawables.opacities[0]=0;
 assert.equal(grab(body,1874.5,1300,face).kind,'head');
});

test('recent cuff tolerance expires and does not steal other grips',()=>{
 const last={x:110,y:108,binding:{point:()=>({x:123,y:116})}};
 const run=(x=111,t=.08,kind='head',delta=0)=>recatch({kind},last,{x,y:110},t,p=>({...p,x:p.x+delta}));
 assert.deepEqual(run(),{binding:last.binding,dx:12,dy:6});
 assert.equal(run(136),undefined);
 assert.equal(run(111,.121),undefined);
 assert.equal(run(111,.06,'head',30),undefined);
 for(const other of ['left','right','collar','body'])assert.equal(run(111,.05,other),undefined);
});

test('handoff shares support without swapping arm angles, then both arms settle',()=>{
 for(const hz of [30,60,144]){
   const step=pairedMotion(),chain=suspension(true);
   let prev=[0,0],overlap=false,q,arms;
   for(let i=0;i<4*hz;i++){
     const t=i/hz;
     const kind=t<1?'right':t<2?'left':t<2.5?'head':t<3?'collar':'body';
     q=chain(1/hz,kind,+(t<3),{x:t<2?Math.sign(Math.sin(t*20)):0,y:0});
     arms=step(1/hz,t<1?-1:t<2?1:0,q.arm*.45,0);
     assert.ok(Math.abs(q.side)<=1&&q.head+q.collar<=1.0001);
     if(i===hz)assert.ok(q.side<0);
     if(i===2*hz)assert.ok(q.head>0&&q.head<.4);
     if(t>1&&t<1.5&&arms.every(a=>a.upper>.2))overlap=true;
     arms.forEach((arm,j)=>{
       assert.ok(Math.abs(arm.upper-prev[j])*hz<6.7);
       prev[j]=arm.upper;
     });
   }
   assert.ok(overlap);
   assert.ok(arms.every(a=>a.upper<.001&&a.elbow<.001&&Math.abs(a.hand)<.001));
   assert.ok(Math.abs(q.side)+q.collar+q.head<.001);
 }
});
