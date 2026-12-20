import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createActivity, createDesktopLink } from '../src/activity.js';
import { startBridgePublisher } from '../src/bridge.mjs';
import { startViewer } from '../src/viewer-server.js';

test('native task completion releases attention without suppressing a final reply', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-live2d-bridge-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'Animation'));
  await Promise.all([
    writeFile(path.join(dir, 'test.model3.json'), JSON.stringify({ Version: 3, FileReferences: { Moc: 'test.moc3', Textures: ['texture.png'] } })),
    writeFile(path.join(dir, 'test.moc3'), Buffer.from([77, 79, 67, 51, 5])),
    writeFile(path.join(dir, 'texture.png'), 'test texture'),
    writeFile(path.join(dir, 'core.js'), '// test only'),
    writeFile(path.join(dir, 'Animation/IDLE.motion3.json'), '{}'),
  ]);
  const link = createDesktopLink({ staleMs: 4300 });
  const source = createActivity();
  t.after(() => { source.dispose(); link.dispose(); });
  const bridgeFile = path.join(dir, 'desktop-bridge.json');
  const {conversation}=await import('../src/runtime/dialogue.mjs');
  const chat=conversation();
  let now=100;
  const viewer = await startViewer({ modelFile: path.join(dir, 'test.model3.json'), coreFile: path.join(dir, 'core.js'), activity: link, bridgeFile, nativeDSH:true, multiplex:true, onDialogue:value=>chat.ingest(value,now) });
  let closed = false;
  const close = async () => { if (closed) return; closed = true; await viewer.close(); };
  t.after(close);
  assert.equal(link.snapshot().connected, false);
  const info = JSON.parse(await readFile(bridgeFile, 'utf8'));
  const post = (body, token = info.token) => fetch(`http://127.0.0.1:${info.port}/bridge`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const send=async body=>{now+=100;const response=await post(body);await response.text();assert.equal(response.status,200)};
  const frame=()=>chat.frame(now,'ground',link.snapshot());
  await send({mode:'thinking',activeCount:2,thinkingPhase:'normal'});
  assert.equal(frame().busy,true);
  await send({mode:'thinking',activeCount:1});
  assert.equal(frame().busy,true);
  await send({mode:'idle',activeCount:0});
  assert.equal(frame().busy,false,'a silent completion should not hold attention for 30 seconds');
  await send({mode:'idle',poll:true});
  assert.equal(link.snapshot().mode,'idle');
  await send({mode:'thinking',activeCount:1});
  await send({mode:'answering',text:'已读回文件',serial:4,last:now});
  await send({mode:'idle',activeCount:0});
  assert.equal(frame().text,'已读回文件');
  assert.equal(frame().talking,true);
  await send({mode:'thinking',activeCount:1});
  await send({mode:'error',activeCount:0});
  assert.equal(frame().busy,false);
  assert.equal(frame().mood,'sad');
  // A failed agent's six-second hold overlaps a new, unrelated turn.
  await send({mode:'error',activeCount:1});
  assert.equal(link.snapshot().mode,'thinking');
  await send({mode:'answering',text:'OK',serial:5,last:now});
  assert.equal(link.snapshot().mode,'answering');
  await send({mode:'error',activeCount:1});
  assert.equal(link.snapshot().mode,'answering');
  await send({mode:'idle',text:'OK',serial:5,last:now-200});
  await send({mode:'error',activeCount:0});
  assert.equal(link.snapshot().mode,'idle');
  assert.equal(frame().text,'OK');
  await send({mode:'error',activeCount:0});
  assert.equal(link.snapshot().mode,'idle');
  await send({mode:'error',activeCount:1});
  await send({mode:'error',activeCount:0});
  assert.equal(link.snapshot().mode,'thinking','a late retry failure must not flash idle');
  await send({mode:'error',mood:'sad'});
  assert.equal(link.snapshot().mode,'error');
  await send({mode:'idle',activeCount:0});
  await send({mode:'error',activeCount:0});
  assert.equal(link.snapshot().mode,'error');
  const wait=()=>new Promise(ok=>setTimeout(ok,220));
  await send({mode:'error',activeCount:1});
  await send({mode:'error',activeCount:0});
  await send({mode:'thinking'});
  assert.equal(link.snapshot().mode,'thinking');
  await wait();
  assert.equal(link.snapshot().mode,'idle','silent retry eventually settles');
  assert.equal(frame().busy,false);
  await send({mode:'error',activeCount:1});
  await send({mode:'error',activeCount:0});
  await send({mode:'error',activeCount:1});
  await wait();
  assert.equal(link.snapshot().mode,'thinking','an old timer cannot stop a new task');
  await send({mode:'error',activeCount:0});
  await send({mode:'idle',text:'done',serial:7,last:now});
  assert.equal(link.snapshot().mode,'idle');
  assert.equal(frame().text,'done');
  await close();
});
