import test from 'node:test';
import assert from 'node:assert/strict';
import {grab,hang,hair,legClearance,suspension} from '../src/runtime/grab.mjs';
import {seatPose} from '../src/runtime/seat.mjs';
import {inertia,liftPose} from '../src/runtime/lift.mjs';
import {struggle} from '../src/runtime/perch.mjs';

test('material point follows sleeve and chooses the topmost triangle',()=>{
 const v=[-.2,.2,-.1,.2,-.2,.1];
 const drawables={count:2,ids:['ArtMeshLayer536','ArtMeshLayer528'],opacities:[1,1],renderOrders:[46,54],indices:[[0,1,2],[0,1,2]]};
 const core={_model:{drawables},getDrawableVertices:()=>v};
 const binding=grab(core,1200,3200);
 assert.equal(binding.kind,'right');
 drawables.opacities[1]=0;
 assert.equal(grab(core,1200,3200).kind,'left');
 assert.equal(grab(core,1800,1500).kind,'head');
 assert.equal(grab(core,1800,2120).kind,'collar');
 v[0]+=.1;v[2]+=.1;v[4]+=.1;
 assert.ok(Math.abs(binding.point().x-1574.9)<1e-6);
});

test('rapid reversals, release and recovery at 30, 60 and 144 Hz',()=>{
 for(const fps of [30,60,144])for(const kind of ['head','collar','left','right']){
   const step=suspension(),spring=inertia();
   let prev=0;
   for(let i=0;i<fps*5;i++){
     const t=i/fps,u=t<3?Math.sign(Math.sin(25*t)):0;
     const m=spring(1/fps,u,-u),g=t<3?1-Math.exp(-12*t):Math.exp(-12*(t-3));
     const q=step(1/fps,kind,g,m),p=seatPose(t,0,0);
     p.ParamEyeLOpen=p.ParamEyeROpen=1;
     struggle(p,t,g,0,m.x);liftPose(p,t,g,m);hang(p,t,g,q);
     assert.ok(Object.values(p).every(Number.isFinite));
     assert.ok(Math.abs(q.angle-prev)*fps<1);
     prev=q.angle;
     for(const side of ['L','R']){
       for(const k of ['LiftArm','KneeFlex'])assert.ok(p['Param'+k+side]>=0&&p['Param'+k+side]<=1);
     }
     if(i===fps*5-1)assert.ok(Math.abs(prev)+Math.abs(q.leg)+Math.abs(q.hem)<.001);
   }
 }
});
test('shoe layers follow the leg correction and reset without drift',()=>{
 const v=[[-.1,0,.001,0],[-.001,0,.1,0],[0,0]];
 const core={_model:{drawables:{ids:[479,472,475].map(n=>'ArtMeshLayer'+n)}},getDrawableVertices:i=>v[i]};
 const reset=legClearance(core),get=core.getDrawableVertices;
 assert.ok((get(1)[0]-get(0)[2])*3749>13.99);
 assert.ok(Math.abs(get(0)[2]-.001-get(2)[0])<1e-7);
 v[0][2]=-.05;reset();assert.equal(get(2)[0],0);
});
test('original hair receives current head angle before evaluation',()=>{
 const values={};
 const internal={physics:{evaluate(){assert.equal(values.ParamAngleZ,5)}}};
 hair(internal,()=>({ParamAngleZ:5,ParamLiftArmL:1}));
 internal.physics.evaluate({setParameterValueById:(id,v)=>values[id]=v},1/60);
 assert.deepEqual(values,{ParamAngleZ:5});
});
