'use strict';
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {verifyWardrobe} = require('./wardrobe-integrity.cjs');
const {readRuntime} = require('./wardrobe-runtime.cjs');
const navigate = require('./navigate.cjs');

// Enabled is leased by the authenticated DSH activity bridge, never read from
// preferences. The standalone pet can outlive a host or survive an HMR swap.
function createGate({root, managed, desk, onRevoke, ttl = 6000}) {
  let status = 'off', live = false, timer, closed = false;
  let local, lease, activeRoot;
  function set(next) {
    if (next !== 'ready') {
      local = undefined;
      activeRoot = undefined;
      lease?.controller.abort();
      lease = undefined;
    } else if (!lease) {
      lease = {token: randomBytes(24).toString('hex'), controller: new AbortController()};
    }
    if (status === next) return;
    status = next;
    desk.setWardrobe(next);
    if (next !== 'ready') onRevoke();
  }
  function check() {
    if (!live || closed) return false;
    const paths = managed ? [root,managed] : [root];
    let reason = 'missing';
    for (const candidate of paths) {
      const result = verifyWardrobe(candidate);
      if (!result.ok) {
        if (result.reason === 'invalid') reason = 'invalid';
        continue;
      }
      const binding = readRuntime(path.dirname(candidate));
      if (binding) {
        local = binding;
        activeRoot = candidate;
        set('ready');
        return true;
      }
      reason = 'binding';
    }
    set(reason);
    return status === 'ready';
  }
  function pulse(enabled) {
    if (closed) return;
    clearTimeout(timer);
    if (!enabled) { live = false; set('off'); return; }
    timer = setTimeout(() => pulse(false), ttl);
    timer.unref();
    if (!live) { live = true; check(); }
  }
  return {
    resource(key, elder) { return local?.(key, elder); },
    get lease() { return lease; },
    get activeRoot() { return activeRoot; },
    get enabled() { return live && !closed; },
    pulse, check, get ready() { return status === 'ready'; },
    close() { closed = true; live = false; clearTimeout(timer); set('off'); }
  };
}

function bindWardrobeQuit(app, installer, close) {
  let waiting = false;
  let requested = false;

  function beforeQuit(event) {
    requested = true;
    if (waiting) { event.preventDefault(); return; }
    if (!installer.active) {
      app.removeListener('before-quit', beforeQuit);
      close();
      return;
    }

    event.preventDefault();
    waiting = true;
    const resume = () => {
      waiting = false;
      app.quit();
    };
    void installer.cancelAndWait().then(resume, resume);
  }

  // The host checks waiting before releasing its bridge and windows.
  app.prependListener('before-quit', beforeQuit);
  return {get waiting() { return waiting; }, get requested() { return requested; }};
}

async function createWardrobe({app, desk, ipcMain, stateDir, coreFile, portraitFile}) {
  const root = path.join(stateDir, 'wardrobe-xmas');
  let viewer, epoch = 0;
  function release() {
    epoch++;
    const old = viewer;
    viewer = null;
    old?.close().catch(() => {});
  }
  const {createWardrobeInstaller, managedWardrobe} = await import('./wardrobe-install.mjs');
  const managed = path.join(stateDir,managedWardrobe,'wardrobe-xmas');
  const gate = createGate({root, managed, desk, onRevoke() { release(); installer.cancel(); }});
  const installer = createWardrobeInstaller({root:stateDir, isEnabled:()=>gate.enabled,
    notify:status=>desk.setWardrobeDownload(status)});
  const quit = bindWardrobeQuit(app, installer, () => gate.close());
  desk.bindWardrobeInstaller({
    async start() { if (!quit.requested && await installer.start()) gate.check(); },
    cancel:installer.cancel
  });
  async function preflight(target) {
    if (target.appearance === 'original') return;
    if (!gate.check()) throw new Error('Local wardrobe unavailable');
    if (target.shape !== 'default' || viewer) return;
    const ticket = epoch;
    const { startViewer } = await import('../src/viewer-server.js');
    const instance = await startViewer({
      modelFile: path.join(gate.activeRoot, 'elder/sdk/holiday.model3.json'),
      portraitFile, coreFile, activity: desk.activity, configDir: stateDir,
      preferencesFile: path.join(stateDir, 'festive-viewer.json'),
      seatPreview: true, festiveBody: true, wardrobe: gate
    });
    if (instance.error || ticket !== epoch || !gate.ready) {
      await instance.close();
      throw new Error('Local body unavailable');
    }
    viewer = instance;
  }
  return {
    root: () => gate.activeRoot, gate, quit,
    boot(pet, stockURL, suffix, getCoatURL) {
      return navigate({pet, desk, ipcMain, stockURL, suffix, preflight,
        getAltURL: () => viewer?.url, getCoatURL,
        getLease: () => gate.lease});
    }
  };
}
module.exports = {createWardrobe, createGate, bindWardrobeQuit};
