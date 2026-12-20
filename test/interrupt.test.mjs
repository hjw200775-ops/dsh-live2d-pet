import test from 'node:test';
import assert from 'node:assert/strict';
import {react,stepTap} from '../src/runtime/tap-response.mjs';
function tick(m,t,state='ground'){
 m.extras={};
 const p={ParamSeat:state==='sit'?1:0,ParamEyeLOpen:1,ParamEyeROpen:1,ParamKneeFlexL:0,ParamAnkleRollL:0};
 stepTap(m,p,t,state);
 return p;
}
for(const mode of ['left','hold','fall'])test('handoff to '+mode,()=>{
 const m={};react(m,{kind:'chest',side:1},0);
 const old=tick(m,500,mode==='fall'?'sit':'ground');
 if(mode==='left')react(m,{kind:'left',side:-1},517);
 const state=mode==='left'?'ground':mode;
 let p=tick(m,516,state);
 assert.equal(p.ParamTorsoX,old.ParamTorsoX);
 if(mode!=='left')assert(!m.lastTap&&!m.tapMotion);
 for(let i=1;i<=26;i++){
  const next=tick(m,516+i*10,state);
  assert(Math.abs(next.ParamTorsoX)<=Math.abs(p.ParamTorsoX));
  if(mode==='left'&&i===10)assert(next.ParamKneeFlexL>0);
  p=next;
 }
 assert(!p.ParamTorsoX&&!m.tapCarry);
});
test('repeat cheek preserves the last pose despite pointer/frame skew',()=>{
 const m={};react(m,{kind:'cheek',side:-1},0);tick(m,520);
 const f=m.tapMotion;
 react(m,{kind:'cheek',side:-1},550);tick(m,544);
 for(const k of ['turn','blush','gaze'])assert.equal(f[k],m.tapMotion[k]);
 tick(m,730);assert(!m.faceTail);
});
