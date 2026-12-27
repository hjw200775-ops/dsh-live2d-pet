import test from 'node:test';
import assert from 'node:assert/strict';
import {armClearance} from '../src/runtime/locks.mjs';

const step = armClearance;
test('independent wrists absorb band jitter, release even near zero',()=>{
  const left={},right={};
  assert.equal(step(left,15,1/60),15);
  assert.equal(step(right,7,1/60),7);
  for(let i=0;i<120;i++){
    assert.equal(step(right,7+Math.sin(i),1/60),7);
    const x=step(left,i%2?8:17,1/60);
    assert.ok(x>=8&&x<=17);
  }
  for(let i=0;i<180;i++){
    const last=left.offset;
    assert.ok(step(left,0,1/60)>=0);
    assert.ok(last-left.offset<=155/60+1e-6);
  }
  assert.equal(left.offset,0);
  assert.equal(right.offset,7);
});
test('does not teleport on long frames and follows sustained contact',()=>{
  const s={};
  step(s,0,.01);
  assert.ok(step(s,500,8)<=19);
  for(let i=0;i<60;i++)step(s,110,1/60);
  assert.ok(s.offset>108&&s.offset<=110);
  const last=s.offset;
  assert.ok(last-step(s,NaN,1/60)<=155/60+1e-6);
});
