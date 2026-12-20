import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desktopLaunchEnv, findElectron, startDesktopPet } from '../src/launch-desktop.mjs';

test('desktop launch strips the host electron flag and reports a missing runtime', () => {
  const env = desktopLaunchEnv({ ELECTRON_RUN_AS_NODE: '1', PATH: 'kept' }, 'C:\\cfg.json');
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(env.DSH_LIVE2D_CONFIG, 'C:\\cfg.json');
  assert.equal(env.PATH, 'kept');
  assert.equal(findElectron('D:\\missing-plugin'), null);
  const calls = [];
  const result = startDesktopPet({
    pluginRoot: 'D:\\missing-plugin',
    configFile: 'C:\\cfg.json',
    spawnProcess(...args) { calls.push(args); return { pid: 1, unref() {} }; },
  });
  assert.equal(result.started, false);
  assert.equal(calls.length, 0);
});
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseWorkDir } from '../src/workdir.cjs';
import { desktopWorkDir } from '../src/launch-desktop.mjs';

test('reject the package and descendants, accept sibling and normalize candidates', () => {
  const root = path.resolve('a','plugin');
  const sibling = root + '-data';
  assert.equal(chooseWorkDir(root, [null, '', 'relative',root,root+'/sub', sibling+'/sub/..']), sibling);
  assert.throws(()=>chooseWorkDir(root,[root+'/tmp/../nested']),RangeError);
  assert.throws(()=>chooseWorkDir('relative',[]),TypeError);
  assert.throws(()=>chooseWorkDir(root,null),TypeError);
  if(process.platform==='win32'){
    assert.throws(()=>chooseWorkDir(root,[root.toUpperCase()]),RangeError);
    assert.equal(chooseWorkDir('D:/plugin',['C:/data']),path.normalize('C:/data'));
  }
});

test('the automatic launch uses a stable existing directory outside the plugin', () => {
  const root=fileURLToPath(new URL('../',import.meta.url));
  const state=desktopWorkDir(root,path.join(root,'src'));
  let options;
  startDesktopPet({pluginRoot:root,configFile:'cfg',env:{DSH_R231_STATE:state},electron:'electron',
    spawnProcess(exe,args,opts){options=opts;return {pid:1}}});
  assert.equal(options.cwd,state);
  assert.equal(chooseWorkDir(root,[state]),state);
});
