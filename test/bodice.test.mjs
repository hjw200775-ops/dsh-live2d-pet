import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBodice,wearBodice,portraitBodice,physicalBodice} from '../src/runtime/bodice.mjs';
import {integrate} from '../src/runtime/integration.mjs';
import {defaultWardrobe} from '../src/runtime/wardrobe.mjs';
import {seatPose} from '../src/runtime/seat.mjs';

test('only the matching layers and their clipping sources switch, never arms or waist',()=>{
 for(const n of [323,324,332,336,347,368,374,394])assert.ok(portraitBodice(n));
 for(const n of [322,348,367,395])assert.ok(!portraitBodice(n));
 for(const n of [189,209,215,227])assert.ok(physicalBodice(n));
 for(const n of [156,181,188,228])assert.ok(!physicalBodice(n));
});

test('alternate chest follows final torso, keeps local motion, bypasses neck and restores raw reader',()=>{
 const base=()=>new Float32Array([0,0,1,0,0,1]);
 const source=base(),physical=base(),live=new Float32Array([.2,.3]),rolled=new Float32Array([.8,.9]);
 const core={_model:{drawables:{ids:['ArtMeshLayer362'],indices:[[0,1,2]],vertexPositions:[physical]}},getDrawableVertices:()=>physical};
 const head={_model:{drawables:{ids:['ArtMesh467','ArtMesh415'],indices:[[0,1,2],[]],renderOrders:[240,337],vertexPositions:[source,live]}},getDrawableVertices:()=>rolled};
 const model={outfit:{chest:true}},step=bindBodice(core,head,model);
 for(let i=0;i<6;i+=2){source[i]+=.1;physical[i+1]+=.12}
 live[0]+=.15;step();
 const result=head.getDrawableVertices(1);
 assert.ok(Math.abs(result[0]-.25)<1e-6&&Math.abs(result[1]-.42)<1e-6);
 assert.equal(head.getDrawableVertices(0),rolled);
 model.original=true;step();assert.equal(head.getDrawableVertices(1),rolled);
 model.original=false;model.outfit.chest=false;step();assert.equal(head.getDrawableVertices(1),rolled);
});

test('touch and release keep chest switch and rig stable for both skirt lengths',async t=>{
 const old={window:globalThis.window,location:globalThis.location,fetch:globalThis.fetch};
 t.after(()=>Object.assign(globalThis,old));
 globalThis.window={};globalThis.location={href:'http://localhost/'};
 globalThis.fetch=async()=>({json:async()=>({FileReferences:{Motions:{}}})});
 const w=defaultWardrobe(),body={x:0,y:0,desktop:{wardrobe:w,mode:'idle',motion:{id:0}}};
 await integrate(body);
 let now=2000;
 for(const skirt of [true,false])for(const chest of [true,false,true]){
  Object.assign(w,{skirt,chest});
  for(const [state,weight,seat] of [['ground',0,0],['ground',1,0],['ground',.005,0],['hold',0,0],['sit',1,1],['ground',0,0]]){
   body.decorate(seatPose(now/1000,seat,0),state,{weight},now+=100,.016,+(state==='hold'),seat);
   assert.equal(body.original,false);assert.equal(wearBodice(body),chest);
   assert.equal(body.extras.Clothes3,+chest);assert.equal(body.extras.Clothes1,+skirt);
  }
 }
});
