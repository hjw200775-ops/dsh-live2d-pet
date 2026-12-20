import test from 'node:test';
import assert from 'node:assert/strict';
import {seatPose} from '../src/runtime/seat.mjs';
import {react,stepTap} from '../src/runtime/tap-response.mjs';
for(const kind of ['stroke','head','cheek','wrist','left','right','body','skirt','collar','chest']){
 test(kind+' variants are distinct, bounded and do not overwrite speech',()=>{
  const m={extras:{}},lines=new Set(),poses=new Set();
  let last;
  for(let i=0;i<9;i++){
   const start=3000*i;
   react(m,{kind,side:1},start);
   const hit=m.lastTap;
   react(m,{kind,side:1},start+100);
   assert.equal(m.lastTap,hit);
   assert.notEqual(hit.variant,last);last=hit.variant;
   for(let t=0;t<=2600;t+=20){
    const pose=seatPose(t/1000,1,1);
    m.speaking=t>400;
    pose.ParamMouthOpenY=.64;pose.ParamMouthForm=.45;
    stepTap(m,pose,start+t,'sit');
    if(m.speaking){assert.equal(pose.ParamMouthOpenY,.64);assert.equal(pose.ParamMouthForm,.45)}
    if(t===340&&i<3){
     lines.add(m.tapCue.caption);
     poses.add(JSON.stringify([pose.ParamAngleX,pose.ParamAngleY,pose.ParamAngleZ,pose.ParamEyeLOpen]));
    }
    assert(Object.values(pose).every(Number.isFinite));
    for(const s of ['L','R'])for(const k of ['HipSwing','AnkleRoll','KneeFlex'])assert(Math.abs(pose['Param'+k+s])<=1.000001);
   }
   assert(!m.tapCue);
  }
  assert.equal(lines.size,3);assert.equal(poses.size,3);
 });
}
test('drag clears the active cue',()=>{
 const m={extras:{}};
 react(m,{kind:'stroke',side:1},0);
 stepTap(m,{},240,'ground');assert(m.tapCue);
 stepTap(m,{},250,'hold');assert(!m.tapCue);
});
test('all five variants per area remain distinct and settle across frame rates',()=>{
 for(const kind of ['stroke','head','cheek','wrist','left','right','body','skirt','collar','chest']){
  const poses=new Set(),lines=new Set();
  for(let variant=0;variant<5;variant++){
   for(const fps of [30,60,120]){
    const m={extras:{},lastTap:{kind,side:1,variant,time:0}};
    for(let i=0;i<=fps*3;i++){
     const t=i*1000/fps;
     const p=seatPose(t/1000,1,1),base={...p};
     stepTap(m,p,t,'sit');
     if(i===fps/3){
      poses.add(JSON.stringify([p.ParamAngleX,p.ParamAngleY,p.ParamAngleZ,p.ParamEyeLOpen]));
      lines.add(m.tapCue.caption);
     }
     for(const side of ['L','R'])for(const joint of ['HipSwing','AnkleRoll','KneeFlex']){
      const k='Param'+joint+side;
      assert(Math.abs(p[k])<=1.000001);
      if(t>=975)assert.equal(p[k],base[k]);
     }
     assert(Object.values(p).every(Number.isFinite));
    }
   }
  }
  assert.equal(poses.size,5,kind);assert.equal(lines.size,5,kind);
 }
});
test('rapid follow-ups and active dialogue can answer silently',()=>{
 const m={extras:{}};
 for(const t of [0,500,2200]){
  m.dialogueBusy=t===2200;
  react(m,{kind:'head',side:1},t);
  stepTap(m,{},t+260,'ground');
  assert.equal(!!m.tapCue.caption,t===0);
 }
});
test('interrupting a cheek dodge preserves visible head angles on the first frame',()=>{
 const m={extras:{},lastTap:{kind:'cheek',side:1,time:0,variant:4}};
 const a=seatPose(0,1,1),b={...a};
 stepTap(m,a,420,'sit');
 react(m,{kind:'wrist',side:-1},436);
 stepTap(m,b,436,'sit');
 for(const k of ['ParamAngleX','ParamAngleY','ParamAngleZ'])assert.equal(a[k],b[k]);
 stepTap(m,seatPose(0,1,1),600,'sit');
 assert(!m.faceBlend);
});
test('rub promotion bypasses debounce once but repeated rub samples do not restart',()=>{
 const m={extras:{}};
 react(m,{kind:'stroke',gesture:'hold',side:1},0);
 react(m,{kind:'stroke',gesture:'rub',side:1},92);
 assert.equal(m.lastTap.gesture,'rub');
 assert.equal(m.lastTap.quiet,true);
 react(m,{kind:'stroke',gesture:'rub',side:1},122);
 assert.equal(m.lastTap.time,92);
});
import {touchWeights,feedback} from '../src/runtime/feedback.mjs';
test('context shifts preferences without turning off responses',()=>{
 const w=(touchContext,gesture)=>touchWeights({touchContext},'leg',gesture,1);
 const base=w({});
 assert(w({mood:'shy'})[3]>base[3]);
 assert(w({mood:'shy',expression:'happy'})[1]>base[1]);
 assert(w({bond:100})[3]>w({bond:0})[3]);
 assert(w({seat:true})[2]>base[2]);
 assert(w({},'hold')[2]>w({},'rub')[2]);
 assert(w({},'rub')[4]>w({},'hold')[4]);
 assert(touchWeights({dialogueBusy:true},'leg','rub',4)[4]<base[4]);
});
test('gentle gestures never use the fast rub protest line',()=>{
 for(const gesture of ['hold','stroke','rub']){
  const m={};
  feedback(m,{}, {kind:'stroke',gesture,variant:4,side:1},340);
  assert.equal(m.tapCue.caption.includes('发夹'),gesture==='rub');
 }
});
test('seated leg caption stays tied to the accepted contact and yields to a busy host',()=>{
 const model={touchContext:{seat:true},extras:{}};
 react(model,{kind:'left',side:-1},0);
 model.touchContext.seat=false;
 feedback(model,{},model.lastTap,320);
 assert.equal(model.tapCue.caption,'哎，差点踩空了。');
 model.dialogueBusy=true;
 react(model,{kind:'right',side:1},2100);
 feedback(model,{},model.lastTap,320);
 assert.equal(model.tapCue.caption,'');
});
test('repeat lines are tied to the same limb family and expire after a break',()=>{
 const model={extras:{}};
 react(model,{kind:'left',side:-1},0);
 assert.equal(model.lastTap.contextLine,undefined);
 react(model,{kind:'right',side:1},1900);
 assert.ok(model.lastTap.contextLine);
 react(model,{kind:'wrist',side:1},3500);
 assert.equal(model.lastTap.contextLine,undefined);
 react(model,{kind:'left',side:-1},6000);
 assert.equal(model.lastTap.contextLine,undefined);
});
