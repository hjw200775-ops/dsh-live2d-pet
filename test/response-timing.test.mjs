import test from 'node:test';
import assert from 'node:assert/strict';
import {response,tapArm,stepTap,react} from '../src/runtime/tap-response.mjs';
test('cheek gaze leads yaw and returns toward touch',()=>{
 const f=response('cheek',50,-1);
 assert(f.gaze>0&&!f.turn);
 assert(response('cheek',640,-1).gaze<0);
});
test('withdrawal passes from hand to elbow to upper arm',()=>{
 for(const side of [-1,1]){
  const a={side:-side,hand:0,elbow:0,upper:0};
  const arm=t=>tapArm(a,response('wrist',t,side));
  assert(arm(20).hand>0&&!arm(20).elbow);
  assert(arm(50).elbow>0&&!arm(50).upper);
  assert(arm(218).upper>arm(135).upper);
  assert.equal(arm(870),a);
 }
});
test('standing support mirrors and leaves the seated base unchanged',()=>{
 for(const kind of ['left','right'])for(const seat of [0,1]){
  const m={},p={ParamSeat:seat,ParamBodyAngleZ:0,ParamKneeFlexL:0,ParamKneeFlexR:0,ParamAnkleRollL:0,ParamAnkleRollR:0,ParamHipSwingL:0,ParamHipSwingR:0};
  react(m,{kind,side:1},0);stepTap(m,p,170,seat?'sit':'ground');
  assert.equal(p.ParamBodyAngleZ,seat?0:kind==='left'?-1.65:1.65);
 }
});
