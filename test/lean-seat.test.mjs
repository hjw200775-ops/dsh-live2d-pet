import test from 'node:test';
import assert from 'node:assert/strict';
import {skirtLift,fitShape} from '../src/runtime/retarget.mjs';
const look={body:'default',lean:true,skirt:false};
test('default leaning seated dress gathers front, lace and rear together',()=>{
 const fit=fitShape('default');
 for(const order of [105,158,164,180,196]){
  assert.equal(skirtLift(fit,look,order,0),0);
  assert.equal(skirtLift(fit,look,order,.5),655);
  assert.equal(skirtLift(fit,look,order,1),1310);
  assert.equal(skirtLift(fit,{...look,lean:false},order,1),0);
  assert.equal(skirtLift(fit,{...look,skirt:true},order,1),0);
 }
 for(const order of [29,104,106,116,120,157,159,163,197,220,260,399])
  assert.equal(skirtLift(fit,look,order,1),0);
});
test('smaller body dress retains its previous seated path',()=>{
 for(const body of ['type1','type2']){
  const fit=fitShape(body);
  for(const s of [0,.25,.5,.75,1]){
   const expected=fit.lower*s*s*(3-2*s)*(1070+300*Math.max(0,Math.min(1,(.55-fit.lower)/.42)));
   assert.ok(Math.abs(skirtLift(fit,{...look,body},164,s)-expected)<1e-8);
  }
 }
});
