import test from 'node:test';
import assert from 'node:assert/strict';
import {airBounds,airAnchor,slideSeat,intent,waistHit,halfSeat,cursorDelta} from '../src/runtime/support.mjs';
import {choose,follow} from '../src/runtime/placement.mjs';

const screen=(id,x,width,scaleFactor=1,px=x)=>{
 const bounds={x,y:0,width,height:1200};
 return {id,scaleFactor,physical:{x:px,y:0},bounds,workArea:{...bounds,height:1160}};
};
const d=screen(1,0,1600),b={width:263,height:470,x:500,y:380};
const w={id:23,x:400,y:415,width:840,height:360,spans:[[400,870],[939,1240]]};
const p={id:w.id,ratio:.38,width:b.width,height:b.height};
test('hover is opt-in and yields to rim, visible ledge, and a throw',()=>{
 const at=(x,y,opts)=>choose({hip:{x,y},b,displays:[d],windows:[w],vx:0,vy:0,...opts}).kind;
 assert.equal(at(700,600),'fall');
 assert.equal(at(700,600,{hover:true}),'hover');
 assert.equal(at(700,600,{hover:true,vy:.64}),'fall');
 assert.equal(at(700,600,{hover:true,vx:-.69}),'fall');
 assert.equal(at(700,415,{hover:true}),'sit');
 assert.equal(at(30,415,{hover:true}),'hide');
 assert.equal(at(900,415,{hover:true}),'hover');
});
test('foot support survives round-trip zoom, monitor removal and work area changes',()=>{
 const anchor=airAnchor(b,d);
 assert.deepEqual(airBounds(anchor,[d],b),b);
 const large=airBounds(anchor,[d],{width:291,height:523});
 assert.equal(large.x+large.width/2,b.x+b.width/2);
 assert.equal(large.y+large.height,b.y+b.height);
 const other=screen(9,-1080,1080);
 other.workArea.y=36;other.workArea.height=710;
 const fixed=airBounds(anchor,[other],b);
 assert.ok(fixed.x>=-1080&&fixed.x+b.width<=0&&fixed.y>=36&&fixed.y+b.height<=746);
 assert.equal(airBounds({u:NaN,v:1},[d],b),undefined);
});
test('dead zone, direction lock, then up or down overrides the slide',()=>{
 assert.equal(intent(7,3,false),'wait');
 assert.equal(intent(-8,2,false),'slide');
 assert.equal(intent(9,9,false),'wait');
 assert.equal(intent(0,16,false),'lift');
 assert.equal(intent(220,-21,true),'slide');
 assert.equal(intent(220,-22,true),'lift');
 assert.equal(intent(-270,25,true),'lift');
 assert.equal(waistHit('default',1875,4830,false),true);
 assert.equal(waistHit('default',1875,4830,true),false);
 assert.equal(waistHit('type2',1875,2170,true),true);
});
test('large pointer deltas cannot cross a covered interval on the same window',()=>{
 for(const body of ['default','type1','type2']){
   const margin=halfSeat(body,b.width);
   const right=slideSeat({...p,margin},w,[d],1200);
   const left=slideSeat(right,w,[d],-2000);
   assert.equal(follow(right,w,[d]).x,Math.round(870-margin-b.width/2));
   assert.equal(follow(left,w,[d]).x,Math.round(400+margin-b.width/2));
   assert.equal(slideSeat(right,{...w,id:51},[d],5),undefined);
   assert.equal(slideSeat(right,{...w,spans:[[939,1240]]},[d],500),undefined);
 }
});
test('a continuous support permits crossing a physical seam with different DPI',()=>{
 const list=[d,screen(2,1600,900,1.5)];
 const ledge={...w,x:1000,width:1200,spans:[[1000,2200]]};
 const start={...p,ratio:.45};
 const delta=cursorDelta({x:1540,y:240},{x:1700,y:240},list);
 assert.equal(delta,210);
 const through=slideSeat(start,ledge,list,delta);
 assert.equal(follow(through,ledge,list).x,Math.round(1700-b.width/2));
 assert.equal(follow(through,ledge,list).y,Math.round(415/1.5-.515*b.height));
 const back=slideSeat(through,ledge,list,-delta);
 assert.ok(Math.abs(back.ratio-start.ratio)<1e-9);
 assert.equal(follow(through,null,list),undefined);
});
