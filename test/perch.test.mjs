import test from 'node:test';
import assert from 'node:assert/strict';
import {anchor,drop,support} from '../src/runtime/perch.mjs';
test('perch tracks the visible edge including negative coordinates',()=>{
 for(const left of [0,-1920]){
 const work={x:left,y:0,width:1920,height:1080};
 for(const y of [150,255,400,820]){
 const b=anchor({x:left+120,y,width:700,height:220},work);
 assert(Math.abs(b.y+b.height*.515-y)<=.51);
 assert(b.x>=work.x&&b.x+b.width<=left+1920);
 }
 assert.equal(anchor({x:left,y:0,width:800,height:400},work),null);
 }
});
test('drop never passes floor and settles',()=>{
 for(const floor of [0,200,892]){
 let last=-27;
 for(let n=0;n<=120;n++){
 const d=drop(-27,floor,n/60);assert(d.y>=last&&d.y<=floor);last=d.y;
 }
 assert.equal(last,floor);assert(drop(-27,floor,2).done);
 }
});
test('support leaves base vertices intact and returns to neutral',()=>{
 const v=new Float32Array([.3,-.04]);
 const core={_model:{drawables:{ids:['ArtMeshLayer529','ArtMeshLayer477']}},getDrawableVertices:()=>v};
 const apply=support(core);apply(1);
 assert(core.getDrawableVertices(0)[0]>v[0]);assert.equal(core.getDrawableVertices(1),v);
 apply(0);assert.equal(core.getDrawableVertices(0),v);
});
