import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shy,chain,activeArm,segment,backAt,freeArmWeight} from '../src/runtime/defense.mjs';
import {react,stepTap} from '../src/runtime/tap-response.mjs';

test('startle precedes recoil, arm gesture, glance and delayed blush recovery',()=>{
 const f=t=>shy(t,1);
 assert.equal(f(67).blink,1);assert.equal(f(54).tuck,0);assert.equal(f(54).blush,0);
 assert(f(205).recoil>f(205).fold);assert(f(311).turn<0&&f(311).glance<0);
 assert(f(708).fold>.95&&f(708).fingers>.99);
 assert(f(1380).glance>.7&&f(1380).turn>0);
 assert(f(2160).fold===0&&f(2160).blush>.2);
 assert.equal(f(2700),undefined);
});
test('mirrored joint trajectories have separate shoulder, forearm and hand pivots',()=>{
 for(let t=0;t<2150;t+=10){
  const a=shy(t,1),b=shy(t,-1);
  assert.equal(a.turn,-b.turn);assert.equal(a.glance,-b.glance);
  for(const side of [1,-1]){
   const l=chain(a,side),r=chain(b,-side);
   assert.equal(l.wx,r.wx);assert.equal(l.wy,r.wy);
   // Forearm stays extended. Allow the slight settling of the free sleeve.
   const span=Math.hypot(l.wx-l.ex,l.wy-l.ey);
   const neutral=Math.hypot(327,600);
   assert(span>=neutral*.83&&span<=neutral*1.004);
   for(const [i,[x,y]] of [[0,[538,2910]],[1,[865,3510]]]){
    const [u,v]=l.bones[i](x,y),[pu,pv]=l.bones[i+1](x,y);
    assert(Math.hypot(u-pu,v-pv)<2);
   }
  }
 }
});
test('elbow tucks without a palm flip or crossing the waist',()=>{
 const at=t=>chain(shy(t,1),1);
 const a=at(0),b=at(395);
 assert(b.wx<a.wx-360);
 assert(Math.abs(a.wx-865)<1e-6&&Math.abs(a.wy-3510)<1e-6);
 for(let t=0;t<=1770;t+=4){
  const arm=at(t);
  const [x,y]=arm.bones[2](965,3780);
  assert(arm.wy>3190&&arm.wy<3600);
  assert(y>arm.wy+150&&x>180);
  const next=at(t+4);
  assert(Math.hypot(next.wx-arm.wx,next.wy-arm.wy)<16);
 }
});
test('seated weight transfer ends above supporting palms',()=>{
 for(const side of [-1,1]){
  for(const y of [3050,3250,3650,3870])assert.equal(freeArmWeight({bone:2,side},y,1),0);
  assert.equal(freeArmWeight({bone:1,side},3450,1),0);
  assert.equal(freeArmWeight({bone:0,side},2210,1),1);
  assert.equal(freeArmWeight({bone:2,side},3650,0),1);
 }
});
test('hips follow the recoil without sliding feet or dragging a seated contact',()=>{
 for(let t=0;t<2700;t+=8){
  const f=shy(t,1);
  assert.deepEqual(backAt(270,6950,f).map(Math.abs),[0,0]);
  assert.deepEqual(backAt(0,3960,shy(t,1,1)).map(Math.abs),[0,0]);
 }
 const f=shy(350,1),dx=y=>backAt(0,y,f)[0];
 assert(dx(2150)<dx(3050)&&dx(3050)<dx(4200)&&dx(4200)<0);
});
test('eyes look back first, fingers relax after weight returns',()=>{
 const f=shy(617,1);
 assert(f.glance>.65&&f.turn<0);
 assert(shy(1140,1).turn>1);
 const g=shy(1190,1);
 assert(g.fingers>.6&&Math.abs(g.weight)<.1);
 for(let t=0;t<2100;t+=5){
  const f=shy(t,1),a=chain(f,1),b=chain(f,-1);
  const [x,y]=a.bones[2](965,3780),[u,v]=b.bones[2](965,3780);
  assert(Math.hypot(x+u,y-v)>1150);
 }
});
test('guard absorbs repeated clicks including the moving cuff and collar, then unlocks',()=>{
 const calls=[],m={reactToClick:k=>calls.push(k)};
 react(m,{kind:'chest',side:-1},0);
 for(let t=50;t<2150;t+=50)for(const kind of ['wrist','collar','chest'])react(m,{kind,side:1},t);
 assert.equal(m.lastTap.time,0);assert.equal(m.lastTap.side,-1);assert.deepEqual(calls,[]);
 react(m,{kind:'collar',side:1},2151);assert.deepEqual(calls,['body']);
});
test('unchanged seated gait, no sustained garment oscillation or lip override during speech',()=>{
 for(const state of ['sit','ground'])for(let t=0;t<=2650;t+=25){
  const m={extras:{key7:1},speaking:true},p={ParamSeat:1,ParamMouthOpenY:.08,ParamKneeFlexL:.4,ParamHipSwingR:.14,ParamEyeLOpen:1,ParamEyeROpen:1};
  react(m,{kind:'chest',side:1},0);stepTap(m,p,t,state);
  assert.equal(p.ParamSeat,1);assert.equal(p.ParamKneeFlexL,.4);assert.equal(p.ParamHipSwingR,.14);
  assert.equal(p.ParamMouthOpenY,.08);assert.equal(m.extras.key7,1);assert(!m.extras.Mouthpucker);
  assert(Math.abs(m.extras.ChestY1||0)<=.223);if(t>=620)assert(Math.abs(m.extras.ChestY1||0)<.163);if(t>=2445)assert(!m.extras.ChestY1);
 }
});
test('side dodge excludes occupied arms and unrelated meshes',()=>{
 const m={tapMotion:shy(540,1),armSide:'right'};
 assert(!activeArm(m,segment(false,87)));assert(activeArm(m,segment(false,73)));
 assert.equal(segment(false,81).bone,0);assert.equal(segment(false,159),undefined);
 assert.equal(segment(true,87).bone,1);assert.equal(segment(true,95).bone,2);
});

test('standing fingers stay outside a long skirt while seated wrist correction remains unchanged',()=>{
 for(let t=0;t<1750;t+=7){
  for(const side of [-1,1]){
   const f=shy(t,side);
   const arm=chain(f,side,true);
   const [x,y]=arm.bones[2](965,3780);
   assert(x>730&&y>arm.wy);
   const sitting=shy(t,side,1);
   assert.equal(chain(sitting,side,true).wx,chain(sitting,side).wx);
  }
 }
});
