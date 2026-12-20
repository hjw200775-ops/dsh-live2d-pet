import test from 'node:test'
import assert from 'node:assert/strict'
import {recoveryGate} from '../src/desktop/recovery-gate.mjs'
test('ignore duplicate graphics recovery requests but allow crash during reload',()=>{
 const g=recoveryGate()
 assert.equal(g.request(0),'reload')
 assert.equal(g.request(1),'pending')
 assert.equal(g.request(2,{crashed:true}),'reload')
 g.ready()
 assert.equal(g.request(3),'reload')
})
test('automatic reload budget expires on a rolling minute and manual retry stays available',()=>{
 const g=recoveryGate()
 for(const stamp of [1,400,1100]){
  assert.equal(g.request(stamp),'reload')
  g.ready()
 }
 assert.equal(g.request(60000),'limit')
 assert.equal(g.request(60001),'reload')
 g.ready()
 assert.equal(g.request(60002),'limit')
 assert.equal(g.request(60003,{manual:true}),'reload')
 g.ready()
 assert.equal(g.request(60004),'limit')
})
