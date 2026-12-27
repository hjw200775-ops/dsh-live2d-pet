import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { setImmediate as tick } from 'node:timers/promises';

// Run the real host entry and provisioning code with no downloader, IPC or Electron.
async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'pet-pending-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const write = (file, text) => writeFile(path.join(dir, file), text);
  await mkdir(path.join(dir, 'src'));
  await mkdir(path.join(dir, 'desktop'));
  await write('desktop/roam.cjs', '// fixture');
  await write('package.json', '{"type":"module"}');
  for (const name of ['index.js', 'christmas.js', 'provision.mjs']) {
    await copyFile(new URL('../src/' + name, import.meta.url), path.join(dir, 'src', name));
  }
  const legacy = await readFile(new URL('../src/legacy-desktop.js', import.meta.url), 'utf8');
  const fake = legacy.replace("import { execFile } from 'node:child_process';",
    "import { hooks } from './hooks.mjs'; const execFile=(ps,args,opts,cb)=>hooks.close(cb);");
  assert.doesNotMatch(fake, /child_process/);
  await write('src/legacy-desktop.js', fake);
  await write('src/hooks.mjs', 'export const hooks={}');
  const deps = {
    'body.mjs': 'ensureBody', 'turn-stop.mjs': 'trackStops', 'local-agent.mjs': 'localAgent',
    'local-chat.mjs': 'localChat', 'viewer-server.js': 'startViewer', 'persona-link.mjs': 'personaLink',
    'dialogue.mjs': 'publishDialogue', 'activity.js': 'createActivity', 'balance.mjs': 'createBalance',
    'bridge.mjs': 'startBridgePublisher', 'log-file.mjs': 'createFileLogger',
    'electron-binary.mjs': 'electronCacheDir electronBinaryPath ensureElectronBinary',
    'core.mjs': 'checkCore CORE_DOWNLOAD_PAGE CORE_FILE', 'launch-desktop.mjs': 'findElectron startDesktopPet',
  };
  for (const [file, names] of Object.entries(deps)) {
    await write('src/' + file, "import { hooks } from './hooks.mjs';\n" + names.split(' ')
      .map(name => `export const ${name}=(...args)=>hooks.${name}?.(...args);`).join('\n'));
  }
  const load = name => import(pathToFileURL(path.join(dir, 'src', name)).href);
  const { hooks } = await load('hooks.mjs');
  const { applyInState } = await load('index.js');
  const calls = [], effects = [], timers = new Set();
  t.mock.method(globalThis, 'setInterval', () => { const id = {}; timers.add(id); return id; });
  t.mock.method(globalThis, 'clearInterval', id => timers.delete(id));
  Object.assign(hooks, {
    createFileLogger: () => ({ log() {} }), checkCore: () => ({ ready: true }),
    ensureBody: async () => { calls.push('body'); return 'fixture'; },
    ensureElectronBinary: () => { calls.push('runtime'); return { electron: dir }; },
    electronBinaryPath: () => dir, close(cb) { calls.push('close'); cb(); },
    startDesktopPet: () => { calls.push('spawn'); return { started: true }; },
    trackStops: () => ({ close() {} }), createActivity: () => ({ dispose() {} }),
    createBalance: () => ({ refresh() {} }), publishDialogue: () => ({ close() {} }),
    startBridgePublisher: () => () => calls.push('stop'),
  });
  const ctx = {
    effect(fn) { effects.push(fn()); }, on() { return () => {}; },
    webServer: { register() { calls.push('register'); return () => calls.push('unregister'); } },
  };
  const record = (pid = 1234, digit = 'a') => write('r22-dialogue.json', JSON.stringify({pid, port: 8888, token: digit.repeat(48)}));
  const start = (options = {}) => applyInState(ctx, { modelFile: 'fixture', coreFile: 'fixture', ...options }, dir);
  const dispose = () => effects.at(-1)?.();
  return { hooks, ctx, calls, timers, record, start, dispose };
}

for (const stage of ['ensureBody', 'ensureElectronBinary']) {
  test('disable during ' + stage + ' then re-enable never starts the stale pet', async t => {
    const f = await fixture(t);
    const ready = Promise.withResolvers(), gate = Promise.withResolvers();
    const original = f.hooks[stage];
    f.hooks[stage] = () => { ready.resolve(); return gate.promise; };
    await f.start();
    await ready.promise;
    await f.dispose();
    f.hooks[stage] = original;
    await f.start();
    gate.resolve(stage === 'ensureBody' ? 'old' : { electron: 'old' });
    await tick();
    await f.dispose();
    await f.dispose();
    assert.equal(f.calls.filter(x => x === 'spawn').length, 1, f.calls.join(','));
    assert.equal(f.calls.filter(x => x === 'unregister').length, 2);
    assert.equal(f.timers.size, 0);
  });
}

test('route failure does not hand off, start a pet or leak timers', async t => {
  const f = await fixture(t);
  await f.record();
  f.ctx.webServer.register = () => { throw Error('route busy'); };
  await assert.rejects(f.start(), /route busy/);
  await tick();
  assert.deepEqual(f.calls, ['stop']);
  assert.equal(f.timers.size, 0);
});

test('dispose while checking assets prevents publication', async t => {
  const f = await fixture(t);
  const ready = Promise.withResolvers(), gate = Promise.withResolvers();
  f.hooks.checkCore = () => { ready.resolve(); return gate.promise; };
  const applying = f.start();
  await ready.promise;
  await f.dispose();
  gate.resolve({ ready: true });
  await applying;
  await tick();
  assert.deepEqual(f.calls, []);
  assert.equal(f.timers.size, 0);
});

test('a viewer resolving after disable is closed instead of registered', async t => {
  const f = await fixture(t);
  const ready = Promise.withResolvers(), gate = Promise.withResolvers();
  f.hooks.startViewer = () => { ready.resolve(); return gate.promise; };
  const applying = f.start({ overlay: true });
  await ready.promise;
  await f.dispose();
  gate.resolve({ close: () => f.calls.push('viewer closed') });
  await applying;
  assert.deepEqual(f.calls, ['stop', 'viewer closed']);
  assert.equal(f.timers.size, 0);
});

const win = { skip: process.platform !== 'win32' };
test('an unavailable replacement leaves the registered process alone', win, async t => {
  const f = await fixture(t);
  await f.record();
  f.hooks.ensureElectronBinary = () => { throw Error('offline'); };
  await assert.rejects(f.start(), /offline/);
  assert.ok(!f.calls.includes('close') && !f.calls.includes('spawn'));
  assert.equal(f.timers.size, 0);
});

test('a replaced registration cannot authorize closing the new owner', win, async t => {
  const f = await fixture(t);
  await f.record();
  f.hooks.ensureBody = async () => { await f.record(4321); return 'body'; };
  await assert.rejects(f.start(), /registration changed/);
  assert.ok(!f.calls.includes('close') && !f.calls.includes('spawn'));
  assert.equal(f.timers.size, 0);
});

test('handoff timeout rejects activation and prevents duplicate spawn', win, async t => {
  const f = await fixture(t);
  await f.record();
  f.hooks.close = cb => cb({ code: 4 });
  await assert.rejects(f.start(), /timed out/);
  assert.equal(f.calls.includes('spawn'), false);
  assert.equal(f.timers.size, 0);
});

test('a matching registered pet is handed off only after readiness', win, async t => {
  const f = await fixture(t);
  await f.record();
  await f.start();
  await f.dispose();
  assert.deepEqual(f.calls, ['register', 'body', 'runtime', 'close', 'spawn', 'unregister', 'stop']);
  assert.equal(f.timers.size, 0);
});

test('disable while waiting for exit cannot restart the pet', win, async t => {
  const f = await fixture(t);
  await f.record();
  const closing = Promise.withResolvers();
  f.hooks.close = cb => closing.resolve(cb);
  const pending = f.start();
  const finish = await closing.promise;
  await f.dispose();
  finish();
  await pending;
  await tick();
  assert.equal(f.calls.includes('spawn'), false);
  assert.equal(f.timers.size, 0);
});

test('a rotated token at the same PID and port is a different registration', win, async t => {
  const f = await fixture(t);
  await f.record();
  f.hooks.ensureBody = async () => { await f.record(1234, 'b'); return 'body'; };
  await assert.rejects(f.start(), /registration changed/);
  assert.ok(!f.calls.includes('close') && !f.calls.includes('spawn'));
  assert.equal(f.timers.size, 0);
});
