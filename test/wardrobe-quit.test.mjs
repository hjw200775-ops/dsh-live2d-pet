import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createWardrobeInstaller} from '../desktop/wardrobe-install.mjs';
import hooks from '../desktop/boot-coats.cjs';

class App extends EventEmitter {
  quit() {
    const event = {prevented:false,preventDefault(){this.prevented=true}};
    this.emit('before-quit',event);
    if (!event.prevented) this.emit('quit');
    return !event.prevented;
  }
}

async function fixture(t) {
  const root=await mkdtemp(path.join(tmpdir(),'dsh-wardrobe-quit-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(path.join(root,'preferences.json'),'keep original');
  return root;
}

test('idle quit closes immediately without cancelling or reentering',()=>{
  const app=new App();
  let closed=0;
  hooks.bindWardrobeQuit(app,{active:false,cancelAndWait(){assert.fail('unexpected wait')}},()=>closed++);
  assert.equal(app.quit(),true);
  assert.equal(closed,1);
  assert.equal(app.listenerCount('before-quit'),0);
});

test('repeated quit requests wait for one active download to settle',async t=>{
  const root=await fixture(t);
  const app=new App();
  let start, rejectPending;
  const received=new Promise(resolve=>{start=resolve});
  const installer=createWardrobeInstaller({root,isEnabled:()=>true,notify(){},
    fetchImpl:(_,options)=>new Promise((resolve,reject)=>{
      options.signal.addEventListener('abort',()=>{rejectPending=()=>reject(options.signal.reason)},{once:true});
      start();
    })});
  let closed=0;
  const status=hooks.bindWardrobeQuit(app,installer,()=>closed++);
  let bridgeReleased=0;
  app.on('before-quit',()=>{if(!status.waiting)bridgeReleased++});
  const work=installer.start();
  await received;
  const quit=once(app,'quit');
  assert.equal(app.quit(),false);
  assert.equal(app.quit(),false);
  assert.equal(status.waiting,true);
  assert.equal(bridgeReleased,0);
  assert.equal(closed,0);
  rejectPending();
  await quit;
  assert.equal(await work,false);
  assert.equal(closed,1);
  assert.equal(bridgeReleased,1);
  assert.equal(status.waiting,false);
  assert.equal(await readFile(path.join(root,'preferences.json'),'utf8'),'keep original');
  assert.deepEqual(await readdir(root),['preferences.json']);
});

const zip=process.env.DSH_WARDROBE_TEST_ZIP;
test('quit during extraction removes owned staging and preserves existing resources',{skip:!zip},async t=>{
  const root=await fixture(t);
  const bytes=await readFile(zip);
  const app=new App();
  await writeFile(path.join(root,'live2dcubismcore.min.js'),'keep core');
  const installer=createWardrobeInstaller({root,isEnabled:()=>true,notify(){},
    fetchImpl:async()=>new Response(bytes)});
  let closed=0;
  hooks.bindWardrobeQuit(app,installer,()=>closed++);
  const work=installer.start();
  const quit=once(app,'quit');
  while(!(await readdir(root)).some(name=>name.startsWith('.wardrobe-install-'))){
    assert.ok(installer.active,'installer completed before exercising extraction cancellation');
    await delay(2);
  }
  assert.equal(app.quit(),false);
  await quit;
  assert.equal(await work,false);
  assert.equal(closed,1);
  assert.deepEqual((await readdir(root)).sort(),['live2dcubismcore.min.js','preferences.json']);
  assert.equal(await readFile(path.join(root,'live2dcubismcore.min.js'),'utf8'),'keep core');
  assert.equal(await readFile(path.join(root,'preferences.json'),'utf8'),'keep original');
});
