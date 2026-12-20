import test from 'node:test';
import assert from 'node:assert/strict';
import {bindPoint,garments} from '../src/runtime/garments.mjs';
import {locks} from '../src/runtime/locks.mjs';

const near=(a,b,t=.001)=>assert.ok(Math.abs(a-b)<t,`${a} differs from ${b}`);
const points=(...pairs)=>Float32Array.from(pairs.flatMap(([x,y])=>[x/3749,(3848.5-y)/3749]));
function mock(rows){
 const ids=rows.map(r=>r[0]),vertexPositions=rows.map(r=>r[1]);
 const drawables={ids,vertexPositions,indices:rows.map(r=>r[3]||[]),opacities:rows.map(()=>1),renderOrders:rows.map(r=>r[2])};
 return {_model:{drawables},getDrawableVertices:i=>vertexPositions[i]};
}
function rig(){
 const leg=s=>points([50*s,3200],[600*s,3200],[600*s,5100],[50*s,5100]);
 const body=mock([['ArtMeshLayer334',points([-310,3060],[0,3060],[310,3060])],
   ['ArtMeshLayer479',leg(-1),93,[0,1,2,2,3,0]],['ArtMeshLayer472',leg(1),100,[0,1,2,2,3,0]],
   ['ArtMeshLayer459',points([-304,4515],[-200,4515])],['ArtMeshLayer445',points([304,4515])],
   ['ArtMeshLayer452',points([240,3400],[315,4450])],['ArtMeshLayer543',points([-310,3060])]]);
 const head=mock([['ArtMesh484',points([-310,3060],[0,4300]),223],['ArtMesh584',leg(-1),118],['ArtMesh109',points([0,1900]),500]]);
 const model={outfit:{skirt:true},original:false};
 const g=garments(body,head,model);
 const step=(seat=0)=>g.step({ParamSeat:seat,ParamSkirtFollow:0},{hem:0,pleat:0});
 const at=(c,i)=>c.getDrawableVertices(i);
 return {body,head,model,g,step,at};
}
test('material binding interpolates the triangle and preserves off-edge trim',()=>{
 const v=[0,0,1,0,0,1],r=[1,1,3,1,1,2],out=[];
 bindPoint(v,[0,1,2],.25,.25)(r,out,0);
 assert.deepEqual(out,[1.5,1.25]);
 bindPoint(v,[0,1,2],.25,-.2)(r,out,0);
 assert.deepEqual(out,[1.5,.8]);
});
test('paired stocking ornaments and shadow masks follow their own final thigh, bows stay rigid',()=>{
 const {body:b,head:h,step,at}=rig();
 const left=at(b,1),right=at(b,2);
 const length=()=>Math.hypot(at(b,3)[0]-at(b,3)[2],at(b,3)[1]-at(b,3)[3]);
 step();const l=length(),rest=at(b,3).slice(),mask=at(h,1).slice(),strap=at(b,5).slice();
 for(let i=0;i<left.length;i+=2){left[i]+=.01;left[i+1]+=.09;right[i]-=.02}
 step(1);
 near(at(b,3)[1],rest[1]+.09);near(at(b,4)[0],304/3749-.02);
 near(at(h,1)[1],mask[1]+.09);near(at(b,5)[2],strap[2]-.02);
 left[3]+=.035;left[5]+=.035;step(1);
 near(length(),l,1e-6);assert.notEqual(at(b,3)[1],at(b,3)[3]);
});
test('apron and white sash share belt motion and skip jaw roll, original pose bypasses the field',()=>{
 const {body:b,head:h,model,step,at}=rig();
 const raw=h._model.drawables.vertexPositions[0];
 const base=raw[0];raw[0]+=.07;
 for(let i=0;i<6;i+=2)at(b,0)[i]+=.01;
 step();near(at(h,0)[0],base+.01);near(at(b,6)[0],at(h,0)[0]);
 assert.equal(at(h,2),h._model.drawables.vertexPositions[2]);
 model.original=true;step();assert.equal(at(h,0),raw);
 model.original=false;model.outfit.skirt=false;step();assert.equal(at(h,0),raw);
});
test('seat hem advances continuously and unwinds without changing visibility',()=>{
 const {head:h,step,at}=rig();
 const trace=[];
 for(let i=0;i<=100;i++){step(i/100);trace.push(at(h,0)[3])}
 for(let i=100;i>=0;i--){step(i/100);near(at(h,0)[3],trace[i],1e-6);if(i)assert.ok(trace[i-1]-trace[i]>0&&trace[i-1]-trace[i]<.001)}
 assert.deepEqual(h._model.drawables.opacities,[1,1,1]);
});
test('visible short hem replaces hidden long collider and restores on switch',()=>{
 const b=mock([['ArtMeshLayer417',points([930,3550])],['ArtMeshLayer521',points([870,3550])]]);
 let short=true;
 const tick=locks(b,null,false,false,{profile(p,s){if(short)p.add(points([400,3550]),s);return short}});
 tick(.016);near(b.getDrawableVertices(1)[0]*3749,870);
 short=false;tick(.016);assert.ok(b.getDrawableVertices(1)[0]*3749>900);
});
