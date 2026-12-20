import {test} from 'node:test';
import assert from 'node:assert/strict';
import {personality} from '../src/runtime/personality.mjs';
import {amplitude} from '../src/runtime/voice.mjs';
import {personaLink,describe} from '../src/persona-link.mjs';
import {conversation} from '../src/runtime/dialogue.mjs';
import companion from '../desktop/companion.cjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {rmSync} from 'node:fs';

test('persistent bond, bounded recent history and mood decay',()=>{
 let now=500000;
 const p=personality({},()=>now);
 p.remember('greet','happy');p.remember('greet','happy');
 assert.equal(p.snapshot().bond,1);
 const restored=personality(JSON.parse(JSON.stringify(p.snapshot())),()=>now);
 now+=90000;assert.equal(restored.snapshot().intensity,.5);
 now+=91000;assert.equal(restored.snapshot().mood,'calm');
 for(let i=0;i<110;i++){now+=31000;restored.remember('reply','shy')}
 assert.equal(restored.snapshot().memory.length,24);
 assert.equal(restored.snapshot().bond,100);
 assert.match(restored.line('invite'),/偷/);
});
test('audio envelope follows sound and closes on silence and end',()=>{
 const wav=new Float32Array(48000);wav.fill(.2,4800,9600);
 assert.equal(amplitude(wav,48000,0),0);
 assert.ok(amplitude(wav,48000,.11)>.8);
 assert.equal(amplitude(wav,48000,1),0);
});
test('reverse channel sanitizes untrusted text and gates generation',async()=>{
 let calls=0,message,section;
 const link=personaLink({inject(_,fn){fn({effect:f=>f(),systemPrompt:{section:s=>{section=s}}})}},
 async()=>({value:'fixture'}),async(url,init)=>{
   calls++;assert.equal(url,'https://api.deepseek.com/chat/completions');
   assert.ok(!init.body.includes('private'));return {ok:true,json:async()=>({choices:[{message:{content:'今天好吗？'}}]})};
 });
 const state={mood:'happy',bond:10,recent:['sit','private'],id:1234};
 assert.ok(!describe(state).includes('private'));
 await link.update(state);assert.equal(calls,0);
 await link.update({...state,generate:true},m=>message=m);
 assert.equal(message.generated,1234);assert.match(section.text(),/开心/);
 await link.update({...state,generate:true},()=>{});assert.equal(calls,1);
 link.close();assert.equal(section.text(),'');
});
test('online request cancellation and fallback never override a new DSH turn',()=>{
 const file=join(tmpdir(),'r22-test-'+process.pid+'.json');
 const dialogue=conversation();
 const c=companion({profile:personality(),fresh:personality,file,dialogue,log:()=>{},send:()=>{}});
 try{
   c.toggle(false);c.online(true);c.notify('greet','ground',100);
   const {id}=c.context();assert.ok(id);
   c.ingest({mode:'thinking',mood:'curious'},200,'ground');
   c.ingest({generated:id,text:'late'},250,'ground');
   assert.equal(dialogue.frame(300,'ground').text,'');
   c.notify('invite','sit',70000);
   c.tick(81000,'sit',dialogue.frame(81000,'sit'),true,()=>{});
   assert.ok(dialogue.frame(81100,'sit').text);
   c.reset();assert.equal(c.context().bond,0);
 }finally{c.close();rmSync(file,{force:true})}
});
