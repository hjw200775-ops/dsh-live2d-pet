import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveModelConfig } from '../src/index.js';
import { ensureBody } from '../src/body.mjs';
import { launchDesktopPet, prepareAssets } from '../src/provision.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Use file markers and intercept the process boundary. This checks the launch
// contract only. It never runs Electron or downloads any model or SDK.
test('an existing stock profile reaches roam.cjs without fetching or altering its files', async t => {
  const home = await mkdtemp(path.join(tmpdir(), 'stock-profile-'));
  t.after(() => rm(home, {recursive:true, force:true}));
  const state = path.join(home, '.dsh', 'live2d');
  const files = new Map([
    ['config.json', '{"autoFetchModel":false,"overlay":false}'],
    ['preferences.json', '{"volume":0}'],
    ['DeepSeek-chan/大肥鱼.model3.json', '{"marker":"face"}'],
    ['body-0.8.0/model/model.model3.json', '{"marker":"body"}'],
    ['live2dcubismcore.min.js', '// marker'],
  ]);
  for (const [name, data] of files) {
    const file = path.join(state, name);
    await mkdir(path.dirname(file), { recursive:true });
    await writeFile(file, data);
  }
  const { configFile, configDir, local } = await resolveModelConfig({}, { home, env:{} });
  assert.equal(configDir, state);
  const assets = await prepareAssets({pluginRoot:root, configDir, local, env:{}});
  assert.ok(assets.model.ready && assets.core.ready && !assets.fetched);
  const body = await ensureBody(state, false);
  assert.equal(body, path.join(state, 'body-0.8.0', 'model', 'model.model3.json'));
  const env = {DSH_R231_MODEL:body, DSH_R231_STATE:state, DSH_R231_FACE:local.modelFile, DSH_R231_CORE:local.coreFile};
  const calls = [];
  const report = await launchDesktopPet({
    pluginRoot:root, configFile, env,
    deps: {
      electron:{findElectron:()=>'unused-electron'},
      spawnProcess(binary, args, opts) { calls.push({binary,args,opts}); return {pid:123}; },
    },
  });
  assert.ok(report.started);
  assert.equal(calls.length,1);
  const [{args,opts}] = calls;
  assert.deepEqual(args, [path.join(root,'desktop','roam.cjs'), body,'--personal']);
  assert.equal(opts.cwd, await realpath(state));
  assert.equal(await realpath(opts.env.DSH_R231_FACE), await realpath(path.join(state,'DeepSeek-chan','大肥鱼.model3.json')));
  assert.equal(opts.env.DSH_R231_CORE, path.join(state,'live2dcubismcore.min.js'));
  assert.equal(opts.env.DSH_LIVE2D_CONFIG, path.join(state,'config.json'));
  for (const [name,data] of files) assert.equal(await readFile(path.join(state,name),'utf8'),data);
});
