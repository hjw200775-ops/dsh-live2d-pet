import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const root = '../src/runtime/';
test('genuine release handler is idempotent and ignores other pointers',async()=>{
  const {finishActivePointer}=await import(root+'pointer-release.mjs');
  const src=await readFile(new URL(root+'perch.mjs',import.meta.url),'utf8');
  const begin=src.indexOf('function endWindowDrag(');
  const end=src.indexOf('const up=e=>',begin);
  assert.ok(begin>=0&&end>begin);
  assert.match(src,/addEventListener\('lostpointercapture',[\s\S]*?endWindowDrag\(e\)/);
  assert.match(src,/addEventListener\('blur',endWindowDrag\)/);
  for(const type of ['lostpointercapture','pointercancel','blur','pointerup']){
    const calls=[];
    const instance={drag:true,dragPointerId:8,connected:true,finishActivePointer,
      window:{perch:{hold:(...args)=>calls.push(args)}},releaseContact:()=>123};
    const endDrag=runInNewContext('('+src.slice(begin,end).trim()+')',instance);
    endDrag({type:'lostpointercapture',pointerId:5});
    endDrag({type:'pointerup',pointerId:8,button:2});
    assert.equal(calls.length,0);
    endDrag(type==='blur'?{type}:{type,pointerId:8,button:0});
    endDrag({type:'pointerup',pointerId:8,button:0});
    assert.deepEqual(calls,[[false,type==='pointerup'?123:null]]);
    assert.equal(instance.drag,false);
    assert.equal(instance.dragPointerId,null);
  }
});
test('ear motion responds to real channel IDs and resets after reduced motion',async()=>{
  const {bindSecondaryMotion}=await import(root+'secondary-binding.mjs');
  const values=[0,0,0];
  const frame=bindSecondaryMotion({ids:['ParamAngleZ','LEar3','REar3'],
    minimumValues:[-30,-1,-1],maximumValues:[30,1,1],drivers:[['ParamAngleZ',.065]],
    channels:[['LEar3',.75],['REar3',-.75]],read:i=>values[i],write:(i,v)=>{values[i]=v}});
  frame(0);values[0]=12;frame(16);
  assert.ok(values[1]>0&&values[2]===-values[1]);
  values[1]=values[2]=0;
  frame(32,true);frame(48,false);
  assert.deepEqual(values,[12,0,0]);
});
