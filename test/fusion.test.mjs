import test from 'node:test';
import assert from 'node:assert/strict';
import {layer} from '../src/runtime/fusion.mjs';

test('portrait keeps original rear hair, ears and face but excludes clothing',()=>{
 for(const order of [0,28])assert.equal(layer('portrait',order),'back');
 for(const order of [289,302,395,618])assert.equal(layer('portrait',order),'front');
 for(const order of [29,288,303,394])assert.equal(layer('portrait',order),'skip');
});
test('body excludes generated face and hair but keeps tail, neck, arms and legs',()=>{
 for(const order of [0,8,39,46,156,227])assert.equal(layer('body',order),'body');
 for(const order of [9,38,228,250,412])assert.equal(layer('body',order),'skip');
});
