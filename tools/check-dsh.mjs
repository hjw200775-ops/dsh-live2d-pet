// Run with: node tools/check-dsh.mjs <directory containing DSH node_modules> <model config.json>
// Uses the installed host services, a loopback-only test peer and synthetic agent events.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as pet from '../src/index.js';

const [hostDir, configFile] = process.argv.slice(2);
assert.ok(hostDir && configFile, 'Pass the DSH installation directory and model config.json');
const resolve = createRequire(path.resolve(hostDir, 'package.json')).resolve;
const load = name => import(pathToFileURL(resolve('@deepseek-ai/' + name)));
const { Context } = await load('cordis');
const { WebServer } = await load('dsh-host-webserver');
const { evaluatePluginCompatibility, getDshRuntimeVersion } = await load('dsh-app-boot');
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
assert.equal(evaluatePluginCompatibility(manifest), undefined);
for (const version of ['0.2.0-rc.2', '0.2.3-alpha.2', '0.3.0-rc.3', '0.3.0']) {
  assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, version);
}
assert.ok(evaluatePluginCompatibility(manifest, {}, '0.4.0'));
const dir = await mkdtemp(path.join(tmpdir(), 'live2d-test-'));
const ctx = new Context();
try {
  ctx.provide('credentials', { resolve: async () => undefined });
  const peer = { signal: new AbortController().signal };
  ctx.on('webserver/authorize', () => ({ kind: 'allow', peer }));
  await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 });
  const url = 'http://127.0.0.1:' + ctx.webServer.port + '/deepseek-live2d/bootstrap';
  const fiber = await ctx.plugin(pet, {
    configFile: path.resolve(configFile), overlay: true, autoFetchModel: false,
    preferencesFile: path.join(dir, 'prefs.json'), bridgeFile: path.join(dir, 'bridge.json'),
  });
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const viewer = await response.json();
  assert.ok(viewer.overlay && !viewer.error, viewer.error);
  assert.equal((await fetch(viewer.url)).status, 200);
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  const agent = { id: 'test' };
  const chunk = data => ({ frame: { type: 'chunk', chunk: data } });
  for (const [event, payload, mode, phase] of [
    ['status', { status: 'running' }, 'thinking', 'waiting'],
    ['assistant-stream', chunk({ type: 'reasoning-delta' }), 'thinking', 'deep'],
    ['assistant-stream', chunk({ type: 'text-delta', text: 'ok' }), 'answering'],
    ['status', { status: 'idle' }, 'idle'],
    ['error', { error: new Error() }, 'error'],
  ]) {
    ctx.emit('agent/' + event, { agent, ...payload });
    const { activity } = await (await fetch(new URL('runtime.json', viewer.url))).json();
    assert.equal(activity.mode, mode);
    if (phase) assert.equal(activity.thinkingPhase, phase);
  }
  await fiber.dispose();
  assert.equal((await fetch(url)).status, 404);
  console.log('PASS DSH', getDshRuntimeVersion(), 'plugin', manifest.version);
} finally {
  await ctx.fiber.dispose();
  await rm(dir, { recursive: true, force: true });
}
