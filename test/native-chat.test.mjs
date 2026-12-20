import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chatTurn} from '../src/local-chat.mjs'
import {conversation} from '../src/runtime/dialogue.mjs'
import {dialogueStream} from '../src/dialogue.mjs'
test('native DSH chat forwards visible deltas once without reasoning or prior chat',async()=>{
 const output=[],reader=dialogueStream()
 const llm={async prepareCall(route){
  assert.equal(route.provider,'localpet')
  return {config:route,async *stream(options){
   assert.equal(options.messages.length,1)
   assert.equal(options.messages[0].content[0].text,'你好')
   assert.equal(options.tools,undefined)
   yield {type:'reasoning-delta',text:'hidden'}
   yield {type:'text-delta',text:'你好'}
   yield {type:'text-delta',text:'呀'}
  }}
 }}
 const result=await chatTurn(llm,'你好',(e,p)=>{
   assert(!JSON.stringify(p).includes('hidden'))
   const s=reader(e,p);if(s)output.push([s.mode,s.text])
 },new AbortController().signal)
 assert.equal(result,'你好呀')
 assert.deepEqual(output,[['thinking',''],['answering','你好'],['answering','你好呀'],['idle','你好呀']])
})
test('model unavailable releases the turn without a second request',async()=>{
 const events=[]
 await assert.rejects(chatTurn({prepareCall:async()=>{throw Error('offline')}},'hi',e=>events.push(e)))
 assert.deepEqual(events,['agent/status','agent/error'])
})
test('long connected work holds attention and disconnect releases it',()=>{
 const c=conversation()
 c.ingest({mode:'thinking',mood:'curious'},0)
 assert.equal(c.frame(37000,'ground',{connected:true,mode:'thinking'}).busy,true)
 assert.equal(c.frame(37400,'ground',{connected:false,mode:'idle'}).busy,false)
})
