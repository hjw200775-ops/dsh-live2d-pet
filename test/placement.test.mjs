import test from 'node:test';
import assert from 'node:assert/strict';
import {choose,follow,edgeAt,peekAmount} from '../src/runtime/placement.mjs';
const display=(id,x,y,width,height,scaleFactor=1)=>{
 const bounds={x,y,width,height};
 return {id,bounds,physical:{x,y},workArea:bounds,scaleFactor};
};
const d=display(1,0,0,1600,1000),other=display(2,1600,-100,1000,800,1.5);
const win={id:7,x:0,y:460,width:1100,height:350,spans:[[0,1100]]};
const b={x:100,y:202,width:263,height:470};
const pick=(x,y,options={})=>choose({hip:{x,y},b,displays:[d],windows:[win],vx:0,vy:0,...options});
test('local placement preserves the release point across the ledge',()=>{
 for(const x of [100,548,990]){
   const r=pick(x,448);
   assert.equal(r.kind,'sit');
   assert.ok(Math.abs(r.bounds.x+131.5-x)<=.5);
   assert.equal(r.bounds.y,218);
 }
});
test('ignore invisible, clipped, occluded and unsupported top edges',()=>{
 for(const w of [{spans:[]},{spans:[[0,445],[480,1100]]},{width:150,spans:[[400,550]]},{height:28},{y:-1},{y:864}]){
   assert.equal(pick(458,w.y??460,{windows:[{...win,...w}]}).kind,'fall');
 }
 assert.equal(pick(1050,460).kind,'fall');
});
test('nearest valid ledge wins, no snapping to a distant centre',()=>{
 assert.equal(pick(510,464,{windows:[win,{...win,id:9,y:465}]}).id,9);
 assert.equal(pick(600,363).kind,'fall');
});
test('stable ratio follows resize and motion, refuses blocked support',()=>{
 const p=pick(275,460);
 assert.equal(follow(p,{...win,x:100,width:800,spans:[[100,900]]},[d]).x,169);
 assert.ok(!follow(p,{...win,spans:[[0,160],[420,1100]]},[d]));
 assert.ok(!follow(p,undefined,[d]));
});
test('outer edge wins close to side, supported ledge further in wins',()=>{
 assert.equal(pick(47,460).side,-1);
 assert.equal(pick(98,460).kind,'sit');
 assert.equal(pick(1540,550).side,1);
 assert.equal(pick(101,550).kind,'fall');
});
test('throw and inward reversal bypass placement, slow descent tolerated',()=>{
 assert.equal(pick(540,460,{vx:.65}).kind,'fall');
 assert.equal(pick(20,460,{vx:-.81}).kind,'fall');
 assert.equal(pick(60,500,{vx:.18}).kind,'fall');
 assert.equal(pick(503,450,{vy:.18}).kind,'sit');
 assert.equal(pick(500,460,{vy:-.23}).kind,'fall');
});
test('mixed DPI, negative and offset seams remain traversable',()=>{
 assert.equal(pick(1599,500,{displays:[d,other]}).kind,'fall');
 assert.equal(pick(1602,500,{displays:[d,other]}).kind,'fall');
 const left=display(3,-1920,100,1536,864,1.25);
 assert.equal(edgeAt({x:24,y:450},[left,d],b),undefined);
 assert.equal(edgeAt({x:-1900,y:430},[left,d],b).side,-1);
 assert.equal(edgeAt({x:1588,y:520},[d,display(2,1600,900,800,600)],b).side,1);
});
test('manual hiding survives auto timeout, peeks periodically and retreats',()=>{
 assert.ok(peekAmount(2,false,true)<peekAmount(2,true,true));
 assert.ok(peekAmount(9,false,true)<peekAmount(6,false,true));
 assert.ok(peekAmount(14,false,true)>.54);
 assert.equal(peekAmount(5,false,false),1);
});
test('resting hair remains visible when approaching on either side',()=>{
 for(const sign of [-1,1]){
   const centre=sign*(.99*263*peekAmount(2,true,true)-131.5);
   assert.ok(Math.abs(centre)<22);
 }
});
test('high ledge accepts a close hip or a top-limited grip, but no distant snap',()=>{
 const high={...win,y:117};
 const at=(y,pointerY,vy=0)=>pick(550,y,{windows:[high],pointer:{x:550,y:pointerY},vy});
 assert.equal(at(131,79).kind,'sit');
 assert.equal(at(213,3).kind,'sit');
 assert.equal(at(213,84).kind,'fall');
 assert.equal(at(213,3,-.72).kind,'fall');
 assert.equal(at(420,3).kind,'fall');
 const p=at(131,79);
 assert.equal(follow(p,{...high,y:300},[d]).y,58);
});
test('negative origin monitor uses its own headroom',()=>{
 const upper=display(9,-1200,-900,1200,900);
 const high={...win,x:-1200,y:-783,spans:[[-1200,-100]]};
 const r=pick(-720,-700,{windows:[high],displays:[upper,d],pointer:{x:-680,y:-899}});
 assert.equal(r.kind,'sit');
});

test('manual seating preserves size across height and width changes, even at row zero',()=>{
 const p=pick(550,206,{windows:[{...win,y:117}],pointer:{x:500,y:2}});
 for(const y of [304,117,70,0,5,117,304,450]){
   for(const width of [420,1100]){
     const dest=follow(p,{...win,width,y,spans:[[0,width]]},[d]);
     assert.deepEqual(dest,{x:Math.round((width-b.width)/2),y:y-242,width:b.width,height:b.height});
   }
 }
 assert.equal(pick(550,206,{windows:[{...win,y:0}],pointer:{x:500,y:2}}).kind,'sit');
});
test('autonomous seats also retain the current pet dimensions at the top',async()=>{
 const {automaticSeat}=await import('../src/runtime/placement.mjs');
 for(const size of [b,{width:208,height:372}]){
   for(const y of [0,70,117,304,500]){
     const dest=automaticSeat({...win,y},[d],size);
     assert.equal(dest.width,size.width);
     assert.equal(dest.height,size.height);
     assert.equal(dest.y,Math.round(y-size.height*.515));
   }
 }
});
