import test from 'node:test';
import assert from 'node:assert/strict';
import {caress,headGesture,respond} from '../src/runtime/caress.mjs';
import {personality} from '../src/runtime/personality.mjs';

test('tap, stationary hold, downward pressure and retreat',()=>{
 const tap=headGesture(10);
 tap.sample(100,-4,3);
 assert.equal(tap.end(120),'tap');
 assert.equal(headGesture(0).sample(451),'hold');
 const press=headGesture(0);
 press.sample(15,2,9);
 assert.equal(press.sample(179),'pending');
 assert.equal(press.sample(182),'hold');
 assert.equal(press.sample(1300,0,37),'hold');
 assert.equal(press.end(2000),'hold');
 assert.equal(headGesture(0).end(230,true),'cancel');
 assert.equal(headGesture(0).sample(30,68,12),'cancel');
});
test('hold up, intentional flick, hand jitter and transition out of a pat',()=>{
 const g=headGesture(0);
 g.sample(40,1,-8);
 assert.equal(g.sample(140,1,-6),'pending');
 assert.equal(g.sample(150,0,0),'pending');
 assert.equal(g.sample(500,0,9),'hold');
 assert.equal(g.sample(610,0,-9),'hold');
 assert.equal(g.sample(741),'drag');
 assert.equal(g.sample(760,0,12),'drag');
 assert.equal(g.end(810),'drag');
 assert.equal(headGesture(0).sample(17,-15,-17),'drag');
});
test('reversals, not event rate, distinguish stroke from rub',()=>{
 for(const hz of [25,60,144,250]){
   for(const [period,label] of [[960,'stroke'],[312,'rub']]){
     const g=headGesture(0);
     for(let i=0;i<hz*2;i++){
       const t=i*1000/hz;
       const state=g.sample(t,18*Math.sin(t*Math.PI*2/period),3*Math.cos(i));
       if(t>650)assert.equal(state,label);
     }
     assert.equal(g.end(2000),label);
   }
 }
});
test('seat and active voice stay anchored, release relaxes to rest',()=>{
 const c=caress(),g=headGesture(0);
 c.begin(g);g.sample(0,0,17);
 let m;
 for(let t=0;t<1800;t+=16)m=c.step(t,.016);
 const p={ParamEyeLOpen:1,ParamEyeROpen:1,ParamMouthOpenY:.65,ParamMouthForm:-.36,ParamPelvis:.15,ParamSeat:1};
 respond(p,m,1,true);
 assert.equal(p.ParamMouthOpenY,.65);assert.equal(p.ParamMouthForm,-.36);
 assert.equal(p.ParamPelvis,.15);
 assert.equal(p.ParamSeat,1);
 assert.ok(p.ParamEyeLOpen<.1&&p.ParamAngleY<0&&m.load>.8);
 assert.equal(c.end(1800),'hold');
 for(let t=1800;t<4000;t+=16)m=c.step(t,.016);
 assert.ok(Object.values(m).every(v=>v===0));
});
test('petting uses existing memory cooldown and survives reload',()=>{
 let t=100;
 const p=personality({},()=>t);
 p.remember('pat','happy');t+=2000;p.remember('pat','happy');
 assert.equal(p.snapshot().bond,1);
 assert.deepEqual(personality(p.snapshot(),()=>t).context().recent,['pat']);
});

