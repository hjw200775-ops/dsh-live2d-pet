import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from '../src/activity-priority.js'
test('running work takes precedence over a prior error',()=>{
 for(const n of [1,2]){
  for(const mode of ['thinking','idle','error'])assert.equal(resolve('error',n,mode,false),'thinking')
  assert.equal(resolve('error',n,'answering',true),'answering')
 }
})
test('resumed work ends without replaying the previous error',()=>{
 assert.equal(resolve('error',0,'idle',true),'idle')
 assert.equal(resolve('error',0,'idle',false),'error')
 assert.equal(resolve('error',0,'error',true),'error')
 for(const mode of ['idle','thinking','answering'])assert.equal(resolve(mode,1,'error',true),mode)
})
