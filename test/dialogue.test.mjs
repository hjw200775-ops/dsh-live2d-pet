import test from 'node:test';
import assert from 'node:assert/strict';
import {dialogueStream,emotion} from '../src/dialogue.mjs';
import {conversation,emotionLayer} from '../src/runtime/dialogue.mjs';
import {seatPose} from '../src/runtime/seat.mjs';

test('only visible assistant text from the active stream is forwarded',()=>{
 const emit=dialogueStream(),agent={id:'one'};
 const chunk=(type,text,who=agent)=>emit('agent/assistant-stream',{agent:who,frame:{type:'chunk',chunk:{type,text}}});
 assert.equal(emit('agent/status',{agent,status:'running'}).mode,'thinking');
 for(const type of ['reasoning-delta','tool-call-delta','user'])assert.equal(chunk(type,'private'),undefined);
 assert.equal(chunk('text-delta','foreign',{id:'two'}),undefined);
 const reply=chunk('text-delta','哈'.repeat(80)+'成功');
 assert.equal(reply.mood,'happy');assert.equal(reply.text.length,40);
 assert.equal(emit('agent/error',{agent,error:'secret'}).text,'');
 assert.equal(chunk('text-delta','late'),undefined);
 assert.equal(emotion('完成了吗？'),'curious');
 assert.equal(emotion('成功','shy'),'shy');
});

test('short coalesced answer survives idle and punctuation closes the mouth',()=>{
 const c=conversation();
 c.ingest({mode:'idle',serial:1,last:2,mood:'happy',text:'好！'},100);
 assert.ok(c.frame(170,'ground').mouth>.6);
 assert.equal(c.frame(310,'ground').mouth,0);
 assert.equal(c.frame(170,'hold').text,'');
 assert.equal(c.frame(170,'fall').mouth,0);
 assert.equal(c.frame(5000,'sit').mood,'calm');
});
test('DSH preempts local greeting, recovers from stale events and respects cooldown',()=>{
 const c=conversation();
 c.initiate('greet',1);assert.ok(c.frame(100,'ground').talking);
 c.ingest({mode:'thinking',mood:'curious'},110);
 assert.equal(c.frame(112,'ground').text,'');
 c.initiate('invite',160);
 assert.equal(c.frame(240,'ground').mode,'thinking');
 assert.equal(c.frame(31000,'ground').busy,false);
 c.initiate('invite',32000);assert.equal(c.frame(32100,'sit').text,'');
 c.initiate('invite',65000);assert.ok(c.frame(65100,'sit').talking);
});
test('rapid emotions blend without overriding grip or seated arm support',()=>{
 const step=emotionLayer();
 let previous=0;
 for(let i=0;i<240;i++){
   const p=seatPose(1,1,1);
   step(p,{mood:i%2?'sad':'surprised',mouth:i%2*.7},1/60,i/60,0,1);
   assert.ok(Math.abs(p.ParamAngleZ-previous)<2);
   assert.equal(p.ParamLiftArmL,0);previous=p.ParamAngleZ;
 }
 const held={ParamMouthOpenY:.4,ParamLiftArmR:.5};
 step(held,{mood:'happy',mouth:.6},1/60,1,1,0);
 assert.equal(held.ParamMouthOpenY,.4);assert.equal(held.ParamLiftArmR,.5);
});

test('rolling 40 character DSH excerpts charge only new symbols and release after stop',()=>{
 const c=conversation(),agent={id:'qa'},emit=dialogueStream();
 const push=(s,t)=>c.ingest(emit('agent/assistant-stream',{agent,frame:{type:'chunk',chunk:{type:'text-delta',text:s}}},t),t);
 c.ingest(emit('agent/status',{agent,status:'running'},1),1);
 push('初始'+'海'.repeat(36)+'🌙风',100);
 push('月🌊新',200);
 c.ingest(emit('agent/status',{agent,status:'idle'},240),240);
 assert.equal(c.frame(450,'ground').talking,true);
 const end=c.frame(900,'ground');
 assert.equal(end.talking,false);
 assert.equal(end.text.endsWith('🌙风月🌊新'),true);
 assert.equal(Array.from(end.text).length,40);
 assert.equal(end.busy,false);
});

test('new DSH turn does not reuse matching text from a previous answer',()=>{
 const c=conversation(),text='上次的句尾也可以是下一次的开头';
 c.ingest({mode:'answering',text,serial:1},100);
 c.ingest({mode:'thinking'},200);
 c.ingest({mode:'answering',text,serial:2},300);
 assert.equal(c.frame(1200,'ground').talking,true);
});
