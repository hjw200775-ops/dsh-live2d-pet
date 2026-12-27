import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {attach,enabledFor} from 'dsh-deepseek-live2d/christmas';
import {createLookOptions} from '../desktop/look-options.mjs';
import {blockedPackEntries} from '../src/desktop/release.mjs';
import {startViewer} from '../src/viewer-server.js';
const require=createRequire(import.meta.url);
const {createGate}=require('../desktop/boot-coats.cjs');
const {verifyWardrobe}=require('../desktop/wardrobe-integrity.cjs');

test('unknown local runtime archives are rejected before decompression',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'dsh-binding-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const {readRuntime}=require('../desktop/wardrobe-runtime.cjs');
  assert.equal(readRuntime(dir),null);
  await writeFile(path.join(dir,'wardrobe-runtime-0.8.3.tgz'),Buffer.alloc(372880,1));
  assert.equal(readRuntime(dir),null);
});

test('all 19 private resources are forbidden in a registry pack',()=>{
  const {hashes}=require('../desktop/wardrobe-integrity.cjs');
  const names=Object.keys(hashes);
  assert.equal(names.length,19);
  assert.deepEqual(blockedPackEntries(names),names);
});

test('separate Christmas entry is off unless its own Cordis effect is live',()=>{
  const state=path.resolve('fake-home');
  let release;
  const ctx={effect(fn){release=fn()}};
  assert.equal(enabledFor(state),false);
  attach(ctx,state);
  assert.equal(enabledFor(state),true);
  assert.equal(enabledFor(state+'-other'),false);
  const first=release;
  attach(ctx,state);
  first();
  assert.equal(enabledFor(state),true);
  release();
  assert.equal(enabledFor(state),false);
});

test('missing, incomplete, invalid and expired wardrobes fail closed',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'dsh-wardrobe-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const root=path.join(dir,'wardrobe-xmas');
  let status='off';
  const gate=createGate({root,desk:{setWardrobe:s=>status=s},onRevoke(){},ttl:50});
  t.after(()=>gate.close());
  assert.equal(gate.check(),false);
  gate.pulse(true);
  assert.equal(status,'missing');
  await mkdir(root);
  await writeFile(path.join(root,'unexpected.mjs'),'throw Error("never evaluated")');
  assert.equal(verifyWardrobe(root).reason,'invalid');
  gate.pulse(false);
  gate.pulse(true);
  assert.equal(status,'invalid');
  assert.equal(gate.ready,false);
  await wait(90);
  assert.equal(status,'off');
  gate.close();
  gate.pulse(true);
  assert.equal(status,'off');
});

test('bridge ignores unauthenticated and dialogue-only toggles',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'dsh-wardrobe-link-'));
  const bridgeFile=path.join(dir,'bridge.json');
  const states=[];
  const viewer=await startViewer({bridgeFile,wardrobe:{pulse:v=>states.push(v)}});
  t.after(async()=>{await viewer.close();await rm(dir,{recursive:true,force:true})});
  const {port,token}=JSON.parse(await readFile(bridgeFile));
  const send=(key,body)=>fetch('http://127.0.0.1:'+port+'/bridge',{method:'POST',
    headers:{Authorization:'Bearer '+key},body:JSON.stringify({mode:'idle',christmas:true,...body})});
  assert.equal((await send('wrong',{activeCount:0})).status,403);
  await send(token,{});await send(token,{activeCount:0,christmas:'true'});
  assert.deepEqual(states,[]);
  await send(token,{activeCount:0});await send(token,{activeCount:0,christmas:false});
  assert.deepEqual(states,[true,false]);
});

test('selection rollback and temporary disable do not overwrite preferred theme',async()=>{
  const saved=[];
  const menu=createLookOptions({write:x=>saved.push(x),shape:'default'});
  await menu.bindLooks({initialHandle:{},stage:async()=>({}),show:async(h,t)=>{
    if(t.shape==='type2')throw Error('render failed');
  }});
  assert.ok(menu.setOriginalShape('type1'));
  const wanted={appearance:'festive',shape:'type1'};
  await menu.choose(wanted);
  await menu.choose({...wanted,shape:'type2'});
  assert.deepEqual(menu.look,wanted);
  assert.equal(menu.state.warning,'failed');
  await menu.choose({...wanted,appearance:'original'},true);
  assert.equal(menu.look.appearance,'original');
  assert.deepEqual(saved,[wanted]);
});
