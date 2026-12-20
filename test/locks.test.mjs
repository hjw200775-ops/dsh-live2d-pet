import test from 'node:test';
import assert from 'node:assert/strict';
import {locks} from '../src/runtime/locks.mjs';
import {strokeLimit,dragStep} from '../src/runtime/lift.mjs';

test('accept a coalesced fast report without predicting past a reversal or a warp',()=>{
 const cap=strokeLimit(),p=x=>({x,y:200});
 assert.equal(cap(p(0),p(90),.015),116);
 assert.equal(cap(p(90),p(90),.005),116);
 assert.equal(cap(p(90),p(265),.026),175);
 assert.equal(cap(p(265),p(90),.016),116);
 assert.equal(cap(p(90),p(-110),.15),116);
 assert.equal(cap(p(-110),p(-1000),.01),116);
 const work={x:0,y:0,width:2560,height:1440},b={x:90,y:200,width:263,height:470};
 assert.equal(dragStep(b,p(265),{x:0,y:0},.025,work,[work],true,175).x,265);
});

function vertex(x,y){
 return new Float32Array([x/3749,(3848.5-y)/3749]);
}
function mock(ids,vertices,orders=[]){
 return {_model:{drawables:{ids,vertexPositions:vertices,opacities:ids.map(()=>1),indices:ids.map(()=>[]),renderOrders:orders}},getDrawableVertices:i=>vertices[i]};
}
test('locks deflect locally, keep roots and face fixed, and settle after the sleeve leaves',()=>{
 for(const fps of [30,60,144]){
   const hand=vertex(-760,3190);
   const body=mock(['ArtMeshLayer530'],[hand]);
   const v=new Float32Array([...vertex(-730,1500),...vertex(-740,3190)]);
   const head=mock(['ArtMesh123','ArtMesh124'],[v,v],[6,440]);
   const step=locks(body,head);
   for(let i=0;i<fps;i++){
     step(1/fps);const x=head.getDrawableVertices(0)[2];
     assert.equal(head.getDrawableVertices(0)[2],x);
   }
   assert.ok(head.getDrawableVertices(0)[2]<v[2]-.01);
   assert.equal(head.getDrawableVertices(0)[0],v[0]);
   assert.equal(head.getDrawableVertices(1),v);
   hand[0]=-.39;
   for(let i=0;i<fps*2;i++){step(1/fps);head.getDrawableVertices(0)}
   assert.ok(Math.abs(head.getDrawableVertices(0)[2]-v[2])<1e-6);
 }
});
test('dress clearance displaces the hand and cuff without shifting the shoulder',()=>{
 const data=[vertex(855,3510),vertex(845,3510),vertex(835,3510),vertex(540,2200)];
 const body=mock([417,521,527,528].map(n=>'ArtMeshLayer'+n),data);
 const step=locks(body);step(.016);
 const delta=i=>body.getDrawableVertices(i)[0]-data[i][0];
 assert.ok(delta(1)>0);
 assert.ok(Math.abs(delta(2)-delta(1))<1e-6);
 assert.equal(delta(3),0);
});

test('merged head-drag sample only bypasses the small cap on a sustained fast stroke',()=>{
 const a={x:548,y:327},b={x:599,y:317},c={x:742,y:296};
 const cap=(to,dt)=>{
   const stroke=strokeLimit(true);
   stroke(a,b,.016);
   return stroke(b,to,dt);
 };
 assert.equal(cap(c,.0306),Math.hypot(143,21));
 assert.equal(cap(c,.012),116);
 assert.equal(cap({x:456,y:338},.031),116);
 assert.equal(cap({x:760,y:317},.5),116);
});

test('a three-report stall on the same stroke is bounded in distance and speed',()=>{
 const run=(x,dt)=>{
   const cap=strokeLimit(true);
   cap({x:941,y:271},{x:1035,y:260},.016);
   return cap({x:1035,y:260},{x,y:227},dt);
 };
 assert.equal(run(1284,.052),Math.hypot(249,33));
 assert.equal(run(1284,.035),116);
 assert.equal(run(1345,.052),116);
 assert.equal(run(1284,.061),116);
});
