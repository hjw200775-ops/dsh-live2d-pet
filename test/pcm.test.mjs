import {test} from 'node:test';
import assert from 'node:assert/strict';
import {speechPCM} from '../src/runtime/voice.mjs';

function pcm(fmt){
 const buffer=new ArrayBuffer(28+fmt+8);
 const b=Buffer.from(buffer);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(fmt,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(22050,24);b.writeUInt32LE(44100,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',20+fmt);b.writeUInt32LE(8,24+fmt);
 [-32768,0,16384,32767].forEach((x,i)=>b.writeInt16LE(x,28+fmt+2*i));
 return buffer;
}
test('mono speech PCM keeps signed samples, duration and original sample rate',()=>{
 for(const fmt of [16,18]){
  const samples=new Float32Array(4);
  const ctx={createBuffer(c,n,hz){
   assert.deepEqual([c,n,hz],[1,4,22050]);
   return {getChannelData:()=>samples};
  }};
  speechPCM(ctx,pcm(fmt));
  assert.deepEqual([...samples],[-1,0,.5,32767/32768]);
 }
});
test('nonstandard or truncated speech falls back to native decoding without allocation',()=>{
 const data=pcm(18);
 for(let i=0;i<data.byteLength;i++)assert.equal(speechPCM({},data.slice(0,i)),null);
 for(const i of [0,4,8,12,16,20,22,24,28,32,34,38,42]){
   const copy=data.slice(0);new Uint8Array(copy)[i]^=3;
   assert.equal(speechPCM({},copy),null);
 }
});
