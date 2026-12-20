import test from 'node:test';
import assert from 'node:assert/strict';
import {landing,balance,limitTilt,limitPose,travel} from '../src/runtime/landing.mjs';
import {jointMotion} from '../src/runtime/joints.mjs';
import {hangingMesh} from '../src/runtime/hanging.mjs';
import {seatPose} from '../src/runtime/seat.mjs';

test('drop responds to speed, stays in bounds and brakes horizontally at touch',()=>{
 for(const height of [0,1,45,240,450,650])for(const v of [-1,0,1]){
   const start=730-height;
   const at=t=>landing(start,730,t,v,10);
   const {hit}=at(0);
   assert.equal(at(hit).y,730);
   assert.equal(at(hit).squash,0);
   assert.ok(at(hit+.45).done);
   assert.equal(at(hit+.45).squash,0);
   let last=0;
   for(let i=0;i<=400;i++){
     const {y,squash,drift}=at(i/240);
     assert.ok(y>=start-10.00001&&y<=730);
     assert.ok(drift>=last-1e-8&&drift<=1);
     assert.ok(squash>=0&&squash<=1);
     if(!height)assert.equal(squash,0);
     if(i/240>hit)assert.equal(drift,at(hit).drift);
     last=drift;
   }
 }
 assert.ok(landing(0,45,.29,0).squash<landing(0,450,.70,0).squash*.35);
 assert.ok(landing(0,450,0,-1).hit>.6&&landing(0,450,0,1).hit<.6);
});

test('rapid reversals preserve inertia and re-grabbing gradually unloads the knees',()=>{
 for(const hz of [30,60,144]){
   const step=balance(),dt=1/hz;
   let turn=0,impact=0;
   for(let i=0;i<4*hz;i++){
     const held=i<hz,sign=i<hz/2?1:-1;
     const next=step(dt,held?sign:0,+held,+(i>=hz&&i<hz*1.25));
     assert.ok(Math.abs(next.turn-turn)<12*dt);
     assert.ok(next.impact>=impact-5*dt-1e-9);
     if(i===Math.floor(hz*.5))assert.ok(next.turn>0);
     if(i===Math.floor(hz*.7))assert.ok(next.turn<-.1);
     if(i===Math.ceil(hz*1.25))assert.ok(next.impact>.8);
     ({turn,impact}=next);
   }
   assert.ok(Math.abs(turn)<.0001&&impact===0);
 }
});

test('opposite wrist cannot inherit a raised arm, even across a slow frame',()=>{
 for(const hz of [20,30,60,144]){
   const step=jointMotion(true);
   let last=0;
   for(let i=0;i<hz*4;i++){
     const j=step(1/hz,i<hz?1:i<3*hz?-1:0,Math.sin(i),Math.cos(i));
     const angle=j.side*j.upper;
     assert.ok(Math.abs(angle-last)*hz<9);
     assert.ok(j.upper>=0&&j.upper<=2.14&&j.elbow>=0&&j.elbow<=.54&&j.hand>=-.32&&j.hand<=.12);
     if(i===2*hz)assert.ok(angle<-1.9);
     last=angle;
   }
 }
 const pose={...seatPose(0,0,0),ParamKneeFlexL:-.5,ParamLiftArmL:2,ParamLiftArmR:0,ParamPelvis:-2};
 limitPose(pose);
 assert.deepEqual([pose.ParamKneeFlexL,pose.ParamLiftArmL,pose.ParamPelvis],[0,1,-1]);
 assert.ok(Math.abs(limitTilt(-.7))<=.182&&limitTilt(.08)===.08);
});

test('both shoe layers cancel hip descent and the thighs stay attached',()=>{
 const ids=[479,472,481,474,504,495,518,509].map(n=>'ArtMeshLayer'+n);
 const vertexPositions=ids.map(()=>Float32Array.from([0,(3848.5-4080)/3749,0,(3848.5-5350)/3749,0,(3848.5-6930)/3749]));
 const core={_model:{drawables:{ids,vertexPositions}},getDrawableVertices:i=>vertexPositions[i]};
 const apply=hangingMesh(core),leg={bend:0,foot:0};
 for(const impact of [0,.25,.5,1]){
   apply({L:leg,R:leg,impact,trail:0,pelvis:0});
   for(let i=0;i<4;i++){
     const v=core.getDrawableVertices(i),rest=vertexPositions[i];
     assert.equal(v[1],rest[1]);
     assert.ok(Math.abs((v[5]-rest[5])*3749-travel*impact)<.001);
     if(impact)assert.ok(Math.abs(v[2])>0&&v[3]>rest[3]);
   }
 }
});
