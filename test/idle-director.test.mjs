import test from 'node:test'
import assert from 'node:assert/strict'
import {idleDirector,playIdle,repertoire} from '../src/runtime/idle-director.mjs'
import {seededRandom} from '../src/runtime/noise.mjs'
test('idle bag covers a full repertoire on both supports without a recent replay',()=>{
 for(const state of ['ground','sit'])for(let i=1;i<21;i++){
  const step=idleDirector(seededRandom(i)),keys=[]
  for(let frame=0;frame<42000&&keys.length<56;frame++){
   const a=step(1/60,true,state)
   if(a&&a.t===0){assert.ok(!keys.slice(-4).includes(a.k));keys.push(a.k)}
  }
  assert.equal(keys.length,56)
  for(let n=0;n<56;n+=14)assert.equal(new Set(keys.slice(n,n+14)).size,14)
 }
})
test('interaction, disabled state, host and seat changes cancel and wait before resuming',()=>{
 const step=idleDirector(()=>.4)
 for(let i=0;i<100;i++)step(.05,true,'ground')
 assert.ok(step(.01,true,'ground'))
 assert.equal(step(.01,false,'ground'),null)
 for(let i=0;i<300;i++)assert.equal(step(.05,false,'ground'),null)
 for(let i=0;i<100;i++)step(.05,true,'ground')
 assert.ok(step(.01,true,'ground'))
 assert.equal(step(.01,true,'sit'),null)
 for(let i=0;i<55;i++)assert.equal(step(.05,true,'sit'),null)
})
test('gestures return to neutral, with safe eyelids and mouth through both sides',()=>{
 for(const k of repertoire)for(const side of [-1,1])for(const seat of [0,1])for(let i=0;i<=120;i++){
  const p={ParamEyeLOpen:1,ParamEyeROpen:1},m={}
  playIdle({k,t:i/30,side,amount:1.06,length:4},p,m,seat)
  assert.ok(Object.values(p).every(Number.isFinite))
  for(const key of ['ParamEyeLOpen','ParamEyeROpen','ParamMouthOpenY'])assert.ok(p[key]>=0&&p[key]<=1)
  if(m.reach)for(const arm of [-1,1])assert.ok(m.reach.idleArm(arm).every(Number.isFinite))
  if(i===0||i===120)for(const [id,x] of Object.entries(p))assert.ok(Math.abs(x-(id.endsWith('Open')?1:0))<1e-6)
 }
})
test('idle joints stay continuous through pickup and release on either side',()=>{
 for(const k of repertoire)for(const side of [-1,1]){
  let prev=[0,0,0]
  for(let i=0;i<=240;i++){
   const m={}
   playIdle({k,t:i/60,side,amount:1,length:4},{},m,0)
   const now=m.reach?.idleArm(side)??[0,0,0]
   now.forEach((v,j)=>{
    assert.ok(Math.abs(v-prev[j])<.07,k+' jump '+i)
    assert.ok(Math.abs(v)<=[2,1.7,.18][j],k)
   })
   if(i===120&&k==='wave')assert.ok(now[1]>1.4&&now[0]<.8)
   if(i===120&&k==='stretch')assert.ok(now[0]>1.8&&now[1]<.12)
   prev=now
  }
  assert.ok(prev.every(v=>Math.abs(v)<1e-6))
 }
})
test('wave initiates at shoulder, shifts weight before raising hand, and spares seated pelvis',()=>{
 for(const side of [-1,1]){
  const sample=(u,seat)=>{
   const p={},m={}
   playIdle({k:'wave',t:3.1*u,length:3.1,amount:1,side},p,m,seat)
   return [p,m.reach.idleArm(side),m.reach.idleArm(-side)]
  }
  const [prep,start]=sample(.09,0)
  assert.ok(Math.abs(prep.ParamPelvis)>0&&start[0]>0&&start[1]===0)
  const [standing,lead,free]=sample(.5,0),[sitting]=sample(.5,1)
  assert.ok(lead[1]>1.4&&free[1]>0&&free[1]<.1)
  assert.ok(side*standing.ParamBodyAngleX>0)
  assert.ok(Math.abs(sitting.ParamPelvis)<.2*Math.abs(standing.ParamPelvis))
 }
})
test('stretch reaches overhead through bent elbows and releases with staggered shoulders',()=>{
 for(const side of [-1,1]){
  function pair(u){
   const m={}
   playIdle({k:'stretch',t:4.6*u,length:4.6,amount:1,side},{},m,0)
   return [m.reach.idleArm(side),m.reach.idleArm(-side)]
  }
  const [up,other]=pair(.25)
  assert.ok(up[0]>other[0]&&up[1]>.7)
  for(const arm of pair(.51))assert.ok(arm[0]>1.8&&arm[1]<.12)
  assert.ok(pair(.75)[0][1]>.7)
  for(const arm of pair(1))assert.ok(arm.every(v=>Math.abs(v)<1e-8))
 }
})
test('wave wrist changes direction after forearm and second sweep eases off',()=>{
 for(const side of [-1,1]){
  function sample(u){
   const p={},m={}
   playIdle({k:'wave',t:3.45*u,length:3.45,amount:1,side},p,m,0)
   return m.reach.idleArm(side)
  }
  assert.ok(sample(.325)[1]>sample(.36)[1])
  assert.ok(sample(.325)[2]<sample(.36)[2])
  assert.ok(sample(.325)[1]>sample(.525)[1])
  assert.ok(sample(.325)[0]>sample(.42)[0])
 }
})
