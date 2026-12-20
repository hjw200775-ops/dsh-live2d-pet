import test from 'node:test';
import assert from 'node:assert/strict';
import {trackStops} from '../src/turn-stop.mjs';
import {dialogueStream} from '../src/dialogue.mjs';
import {conversation} from '../src/runtime/dialogue.mjs';
import companion from '../desktop/companion.cjs';

function fixture(){
 let send,closed=false;
 const tracker=trackStops({on(name,fn){
   assert.equal(name,'session/event');send=fn;return ()=>{closed=true};
 }});
 const emit=dialogueStream();
 const status=(agent,status)=>emit('agent/status',tracker.packet('agent/status',{agent,status}));
 const text=(agent,text)=>emit('agent/assistant-stream',{agent,frame:{type:'chunk',chunk:{type:'text-delta',text}}});
 const end=(agent,kind)=>send(agent.session,{type:'turn/end',data:{reason:{kind}}});
 return {status,text,end,tracker,closed:()=>closed};
}
test('aborting the owner removes the excerpt and leaks no session metadata',()=>{
 const f=fixture(),a={id:'a',session:{}};
 f.status(a,'running');f.text(a,'partial');f.end(a,'aborted');
 assert.deepEqual(f.status(a,'idle'),{mode:'idle',mood:'calm',cancelled:true});
 f.status(a,'running');f.text(a,'next');f.end(a,'completed');
 assert.equal(f.status(a,'idle').text,'next');
 f.tracker.close();assert.ok(f.closed());
});
test('a background agent stop cannot discard another agent’s answer',()=>{
 const f=fixture(),a={id:'a',session:{}},b={id:'b',session:{}};
 f.status(a,'running');f.status(b,'running');f.text(b,'visible');
 f.end(a,'aborted');assert.equal(f.status(a,'idle'),undefined);
 assert.equal(f.status(b,'idle').text,'visible');
});
test('an aborted turn clears simulated speech and cancels pending memory and audio',async()=>{
 const chat=conversation();let remembered=0;
 const c=companion({profile:{remember(){remembered++}},dialogue:chat,send:()=>assert.fail(),log(){}});
 try{
  c.toggle(false);
  c.ingest({mode:'answering',text:'partial',serial:1},100,'ground');
  assert.equal(chat.frame(150,'ground').talking,true);
  c.ingest({mode:'idle',text:'partial',serial:1},155,'ground');
  c.ingest({mode:'idle',cancelled:true,text:'discard'},160,'ground');
  const frame=chat.frame(165,'ground');
  assert.equal(frame.text,'');assert.equal(frame.busy,false);assert.equal(frame.mouth,0);
  await new Promise(r=>setTimeout(r,80));
  assert.equal(remembered,0);
 }finally{c.close()}
});

test('after cancellation, defer unsolicited invitations but accept the next response',()=>{
 const chat=conversation();
 const c=companion({profile:{context:()=>({})},dialogue:chat,send:()=>assert.fail()});
 try{
  c.toggle(false);c.online(true);
  c.ingest({mode:'idle',cancelled:true},100,'ground');
  c.notify('invite','ground',950);
  assert.equal(c.context().generate,false);
  c.ingest({mode:'answering',text:'下一轮',serial:1},1000,'ground');
  assert.equal(chat.frame(1020,'ground').text,'下一轮');
  c.notify('greet','ground',15101);
  assert.equal(c.context().generate,true);
 }finally{c.close()}
});
