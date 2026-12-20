import test from 'node:test';
import assert from 'node:assert/strict';
import {attachNeck,settlePose} from '../src/runtime/attachment.mjs';

function mesh(name){
 const v=Float32Array.of(0,.5,.03,.51,-.03,.51,0,.49);
 return {_model:{drawables:{ids:[name],vertexPositions:[v]}},getDrawableVertices:()=>v};
}
test('neck follows the moving collar without reshaping the portrait or accumulating drift',()=>{
 const b=mesh('ArtMeshLayer291'),h=mesh('ArtMesh109');
 const raw=h.getDrawableVertices(0),initial=raw.slice(),neck=attachNeck(b,h);
 assert.deepEqual(h.getDrawableVertices(0),initial);
 const body=b.getDrawableVertices(0),rest=body.slice();
 for(const dx of [110,-110,0]){
   for(let i=0;i<body.length;i+=2){
     body[i]=rest[i]+dx/3749;body[i+1]=rest[i+1]+dx/3749;
   }
   neck();
   const out=h.getDrawableVertices(0);
   for(let i=0;i<out.length;i+=2){
     assert.ok(Math.abs((out[i]-raw[i])*3749-dx)<24.01);
     assert.ok(Math.abs((out[i+1]-raw[i+1])*3749-dx)<12.01);
   }
   assert.deepEqual(raw,initial);
 }
 assert.deepEqual(h.getDrawableVertices(0),initial);
});
test('abrupt direction changes are rate limited, expressions remain independent',()=>{
 for(const hz of [30,60,120]){
   let last=0;
   const smooth=settlePose();
   smooth({ParamBodyAngleZ:0},1/hz,0);
   for(let i=0;i<2*hz;i++){
     const p={ParamBodyAngleZ:i<hz/2?10:i<hz?-10:0,ParamMouthOpenY:.73};
     smooth(p,1/hz,i<hz?1:0);
     assert.ok(Math.abs(p.ParamBodyAngleZ-last)<=32/hz+1e-6);
     assert.equal(p.ParamMouthOpenY,.73);last=p.ParamBodyAngleZ;
   }
   assert.ok(Math.abs(last)<.001);
 }
});

test('pat rotation preserves portrait distances and restores the original vertices',()=>{
 const b=mesh('ArtMeshLayer291'),h=mesh('ArtMesh109');
 const raw=h.getDrawableVertices(0).slice(),neck=attachNeck(b,h);
 const distance=(v,k)=>Math.hypot(v[k]-v[0],v[k+1]-v[1]);
 for(const side of [-1,.4,1]){
   neck({side,load:.9,pressure:1,tap:0});
   const v=h.getDrawableVertices(0);
   assert.notDeepEqual(v,raw);
   for(let k=2;k<raw.length;k+=2)assert.ok(Math.abs(distance(raw,k)-distance(v,k))<1e-7);
 }
 neck();
 assert.deepEqual(h.getDrawableVertices(0),raw);
});
test('turns keep the chin over the moving collar independent of shadow travel',()=>{
 const b=mesh('ArtMeshLayer291'),h=mesh('ArtMesh109')
 const d=h._model.drawables,tip=Float32Array.of(-1/3749,(3848.5-1918)/3749)
 d.ids.push('ArtMesh102');d.vertexPositions.push(tip)
 h.getDrawableVertices=i=>d.vertexPositions[i]
 b.neckSocket=()=>({x:40,y:0})
 const step=attachNeck(b,h)
 for(const x of [-85,0,85]){
   tip[0]=(x-1)/3749
   d.vertexPositions[0][0]=-x/3749
   const v=b.getDrawableVertices(0)
   for(let j=0;j<v.length;j+=2)v[j]+=12/3749
   step(null,0,{})
   assert.ok(Math.abs((h.getDrawableVertices(1)[0]-v[0])*3749+1)<.01)
 }
})
test('yaw translates the whole portrait toward the turn and returns without drift',()=>{
 const b=mesh('ArtMeshLayer291'),h=mesh('ArtMesh109')
 b.neckSocket=()=>({x:0,y:0})
 const raw=h.getDrawableVertices(0).slice(),step=attachNeck(b,h)
 for(const yaw of [26,0,-26,0]){
  step(null,0,{ParamAngleX:yaw})
  const v=h.getDrawableVertices(0)
  for(let j=0;j<v.length;j+=2){
   const dx=(v[j]-raw[j])*3749
   assert.ok(yaw?dx*Math.sign(yaw)>60&&Math.abs(dx)<70:Math.abs(dx)<.01)
   assert.ok(Math.abs(dx-(v[0]-raw[0])*3749)<.01)
  }
 }
})
