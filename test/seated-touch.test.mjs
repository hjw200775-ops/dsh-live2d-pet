import test from 'node:test';
import assert from 'node:assert/strict';
import {seatPose} from '../src/runtime/seat.mjs';
import {react,stepTap} from '../src/runtime/tap-response.mjs';

for(const [kind,side,other] of [['left','L','R'],['right','R','L']]){
 test('seated '+kind+' tap stays within range through every swing phase',()=>{
  for(let start=0;start<4000;start+=20){
   const m={extras:{}};
   react(m,{kind,side:kind==='left'?-1:1},start);
   for(let t=0;t<=1100;t+=5){
    const pose=seatPose((start+t)/1000,1,1),base={...pose};
    stepTap(m,pose,start+t,'sit');
    for(const key of ['ParamHipSwing','ParamAnkleRoll','ParamKneeFlex']){
     assert(Math.abs(pose[key+side])<=1+1e-12);
     assert.equal(pose[key+other],base[key+other]);
     if(t>=975)assert.equal(pose[key+side],base[key+side]);
    }
    assert.equal(pose.ParamSeat,1);
    assert.equal(pose.ParamPelvis,base.ParamPelvis);
   }
  }
 });
}
