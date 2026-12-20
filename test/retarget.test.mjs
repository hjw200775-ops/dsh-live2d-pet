import test from 'node:test';
import assert from 'node:assert/strict';
import {armFrame,fitShape,portraitArm,physicalArm,supportShift} from '../src/runtime/retarget.mjs';
import {integrate} from '../src/runtime/integration.mjs';
import {seatPose} from '../src/runtime/seat.mjs';
import {defaultWardrobe} from '../src/runtime/wardrobe.mjs';

test('feet and hips share desktop supports without scaling the head',()=>{
 for(const key of ['default','type1','type2']){
   const f=fitShape(key);
   assert.equal(f.sole+supportShift(f,0,false),7334);
   assert.equal(f.bare+supportShift(f,0,true),7334);
   assert.ok(Math.abs(f.hip+supportShift(f,1,false)-7697*.515)<.001);
   assert.ok(f.jaw[1]<f.shoulderLine&&f.shoulderLine<f.left.wrist[1]);
 }
});
test('sleeve retains its width when the arm reaches horizontal',()=>{
 for(const key of ['default','type1','type2']){
   const f=fitShape(key);
   const move=armFrame(f,'left',[{x:0,y:0},{x:-485,y:-690},{x:-855,y:-1320}]);
   const a=[];
   for(const x of [-90,90])move(x/3749,.33,2540,a,a.length);
   assert.ok(Math.abs(Math.hypot(a[0]-a[2],a[1]-a[3])*3749-180)<.001);
 }
});
test('prop clipping sources and shoulders have the same owner',()=>{
 for(const n of [73,84,250,258,303,322,688,704])assert.equal(portraitArm(n),'right');
 for(const n of [90,100,254,267,675,687])assert.equal(portraitArm(n),'left');
 for(const n of [237,280,324,407])assert.equal(portraitArm(n),undefined);
 assert.equal(physicalArm('ArtMeshLayer504'),'right');
 assert.equal(physicalArm('ArtMeshLayer518'),'left');
});
async function rig(t){
 const motion={id:1,key:'FingerOut'};
 const body={desktop:{mode:'idle',wardrobe:{...defaultWardrobe(),chest:true,skirt:true,body:'type1',lean:true},motion}};
 const old=globalThis.window,loc=globalThis.location;
 globalThis.window={};globalThis.location={href:'http://localhost/index.html'};
 t.after(()=>{globalThis.window=old;globalThis.location=loc});
 t.mock.method(globalThis,'fetch',async url=>({ok:true,json:async()=>String(url).endsWith('model.model3.json')?
   {FileReferences:{Motions:Object.fromEntries(['FingerOut','FingerBack','Answering','Return'].map(k=>[k,[{File:k}]]))}}:
   {Meta:{Duration:1},Curves:[{Target:'Parameter',Id:String(url).endsWith('Answering')?'Movement2':'Movement3',Segments:[0,0,0,1,1]}]}}));
 await integrate(body);
 const tick=(ms,state='sit',pat=null)=>{
   const s=+(state==='sit'),p=seatPose(ms/1000,s,s);
   body.decorate(p,state,pat,ms,.016,+(state==='hold'),s);
   return p;
 };
 return {body,tick};
}
test('head touch and air transitions retain selected proportions, clothes, lean and free hand',async t=>{
 const {body,tick}=await rig(t);
 tick(0);tick(1300);
 for(const [i,st] of ['sit','hold','fall','ground','hide','peek','return'].entries()){
   tick(1500+i*250,st,{weight:.3});
   assert.equal(body.extras.Clothes2,.4);assert.equal(body.extras.Clothes3,1);
   assert.equal(body.extras.LeanInput,-30);assert.equal(body.armSide,'right');
   assert.equal(body.extras.Movement3,1);
 }
 body.captured='right';tick(3500,'hold');assert.equal(body.extras.Movement3,0);
 body.captured=null;tick(4000);assert.equal(body.extras.Movement3,1);
});
test('answer raises the other hand while the seat continues to own the legs',async t=>{
 const {body,tick}=await rig(t);
 body.desktop.motion={id:0};body.desktop.mode='answering';
 tick(0);const pose=tick(1200);assert.equal(pose.ParamSeat,1);
 assert.equal(body.armSide,'left');assert.equal(body.extras.Movement2,1);
 body.desktop.mode='idle';tick(1350);tick(2500);
 assert.equal(body.armSide,null);
});
