import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captionBlocked,syncCaptionPriority} from '../src/runtime/caption-priority.mjs';
import {react} from '../src/runtime/tap-response.mjs';
import {feedback} from '../src/runtime/feedback.mjs';
test('caption priority covers quiet tasks, hidden bubbles and speech',()=>{
 for(const mode of ['thinking','answering','error'])assert.equal(captionBlocked(null,mode),true);
 for(const speech of [{text:'x'},{mouth:.1},{busy:true},{showBubbles:false}])
  assert.equal(captionBlocked(speech,'idle'),true);
 for(const speech of [null,undefined,{},{showBubbles:true,text:'',mouth:0,busy:false}])
  assert.equal(captionBlocked(speech,'idle'),false);
});
test('preempted line stays silent, without discarding the motion or silencing the next contact',()=>{
 for(const kind of ['cheek','chest','wrist','stroke','right','body','skirt','collar','head']){
  const m={};
  react(m,{kind,side:1},0);
  const tap=m.lastTap;
  feedback(m,{},tap,350);
  assert.ok(m.tapCue.caption);
  syncCaptionPriority(m,null,'thinking');
  syncCaptionPriority(m,null,'idle');
  feedback(m,{},tap,800);
  assert.equal(m.lastTap,tap);
  assert.equal(m.tapCue.caption,'');
  react(m,{kind,side:-1},2800);
  feedback(m,{},m.lastTap,350);
  assert.ok(m.tapCue.caption);
 }
});
test('contact during a silent tool step cannot surface after it ends',()=>{
 const m={};
 syncCaptionPriority(m,{},'thinking');
 react(m,{kind:'cheek',side:1},0);
 assert.equal(m.lastCaptionTime,undefined);
 syncCaptionPriority(m,{},'idle');
 feedback(m,{},m.lastTap,450);
 assert.equal(m.tapCue.caption,'');
});
