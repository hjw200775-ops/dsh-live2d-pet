import test from 'node:test';
import assert from 'node:assert/strict';
import {neckField} from '../src/runtime/neck.mjs';
const pair=(x,y)=>[{x,y},{x,y}];
test('collar remains seated while chin moves and upper neck follows',()=>{
 const field=neckField(pair(65,-15),pair(10,5));
 assert.ok(field(0,1840).x>48);
 assert.ok(Math.abs(field(0,2000).x-10)<2);
 assert.ok(field(0,1840).y<0);
});
test('lateral bend loads opposite sides and stays finite under reversal',()=>{
 for(const s of [-1,1]){
  const field=neckField([{x:250*s,y:-28*s},{x:250*s,y:28*s}],pair(0,0));
  assert.ok((field(95,1810).y-field(-95,1810).y)*s>15);
  let prev=0;
  for(let y=1470;y<=2010;y++){
   const q=field(90,y);
   assert.ok(Math.abs(q.x)<95&&y+q.y>prev);
   prev=y+q.y;
  }
 }
});
test('common translation is invariant through neck, shadow and outline',()=>{
 const f=neckField(pair(250,44),pair(250,44));
 for(const y of [1500,1790,1890,1980,2010])assert.deepEqual(f(0,y),{x:250,y:44});
});
import {driveNeck} from '../src/runtime/neck.mjs';
test('native bend is delayed, reversible, frame-rate stable and bounded',()=>{
 const ends=[];
 for(const hz of [30,60,120]){
   const step=driveNeck();
   let p;
   for(let j=0;j<hz*2;j++){
     p={ParamAngleX:j<hz?-24:24,ParamAngleY:j<hz?-15:15};
     step(p,null,1/hz);
     if(!j)assert.ok(p.ParamNeckPitch<0&&p.ParamNeckPitch>-.45);
     if(j===hz)assert.ok(p.ParamNeckBend<0);
     assert.ok(Math.abs(p.ParamNeckBend)<1&&Math.abs(p.ParamNeckPitch)<1);
   }
   ends.push(p.ParamNeckBend);
   for(let j=0;j<hz;j++){p={};step(p,null,1/hz)}
   assert.ok(Math.abs(p.ParamNeckBend)<.00001&&Math.abs(p.ParamNeckPitch)<.00001);
 }
 assert.ok(Math.max(...ends)-Math.min(...ends)<.0001);
});
test('roll is applied once through native angles during recoil',()=>{
 const step=driveNeck();
 let p;
 for(let j=0;j<45;j++){
   p={ParamAngleX:-16,ParamAngleZ:12};
   step(p,null,1/60,{kind:'chest',turn:-2,roll:-.12});
 }
 assert.ok(p.ParamAngleZ< -5&&p.ParamAngleZ> -6&&p.ParamNeckBend<0);
});
import {neckTurn} from '../src/runtime/neck.mjs'
test('native cervical correction preserves full angles and mirrored motion',()=>{
 for(let x=-30;x<=30;x++)for(let z=-30;z<=30;z+=5){
  const pose={ParamAngleX:x,ParamAngleY:17,ParamAngleZ:z}
  const a=neckTurn(pose),b=neckTurn({ParamAngleX:-x,ParamAngleY:17,ParamAngleZ:-z})
  assert.deepEqual(pose,{ParamAngleX:x,ParamAngleY:17,ParamAngleZ:z})
  assert.ok(Math.abs(a.x+b.x)<1e-8&&Math.abs(a.angle+b.angle)<1e-8&&a.y===b.y)
  assert.ok(Math.abs(a.x)<=75&&Math.abs(a.y)<20&&Math.abs(a.angle)<.32)
 }
})
import {cervicalWeight} from '../src/runtime/neck.mjs'
test('shared collar weights pin the neckline and follow the skull progressively',()=>{
 assert.equal(cervicalWeight(2010),0)
 assert.equal(cervicalWeight(1780),1)
 for(let y=1750;y<=2050;y++){
   const delta=cervicalWeight(y)-cervicalWeight(y+1)
   assert.ok(delta>=0&&delta<.008)
 }
})
test('contact shadow follows yaw and pitch without changing head amplitude',()=>{
 const neutral=neckTurn({})
 assert.equal(neutral.shadeX,0)
 assert.equal(neutral.shadeY,0)
 for(const x of [5,12,26,30]){
  const a=neckTurn({ParamAngleX:x}),b=neckTurn({ParamAngleX:-x})
  assert.ok(a.shadeX>0&&a.shadeX===-b.shadeX&&a.slope===-b.slope)
  assert.equal(a.shadeY,b.shadeY)
 }
 assert.ok(neckTurn({ParamAngleY:20}).shadeY<0)
 assert.ok(neckTurn({ParamAngleY:-20}).shadeY>0)
})
