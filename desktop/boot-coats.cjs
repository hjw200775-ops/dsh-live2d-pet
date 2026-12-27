'use strict';
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {verifyWardrobe} = require('./wardrobe-integrity.cjs');
const {readRuntime} = require('./wardrobe-runtime.cjs');
const navigate = require('./navigate.cjs');

// Enabled is leased by the authenticated DSH activity bridge, never read from
// preferences. The standalone pet can outlive a host or survive an HMR swap.
function createGate({root, desk, onRevoke, ttl = 6000}) {
  let status = 'off', live = false, timer, closed = false;
  let local, lease;
  function set(next) {
    if (next !== 'ready') {
      local = undefined;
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
    const result = verifyWardrobe(root);
    local = result.ok ? readRuntime(path.dirname(root)) : null;
    set(result.ok && !local ? 'binding' : result.reason);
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
    pulse, check, get ready() { return status === 'ready'; },
    close() { closed = true; live = false; clearTimeout(timer); set('off'); }
  };
}

function createWardrobe({app, desk, ipcMain, stateDir, coreFile, portraitFile}) {
  const root = path.join(stateDir, 'wardrobe-xmas');
  let viewer, epoch = 0;
  function release() {
    epoch++;
    const old = viewer;
    viewer = null;
    old?.close().catch(() => {});
  }
  const gate = createGate({root, desk, onRevoke: release});
  app.once('before-quit', () => { gate.close(); release(); });
  async function preflight(target) {
    if (target.appearance === 'original') return;
    if (!gate.check()) throw new Error('Local wardrobe unavailable');
    if (target.shape !== 'default' || viewer) return;
    const ticket = epoch;
    const { startViewer } = await import('../src/viewer-server.js');
    const instance = await startViewer({
      modelFile: path.join(root, 'elder/sdk/holiday.model3.json'),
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
    root, gate,
    boot(pet, stockURL, suffix, getCoatURL) {
      return navigate({pet, desk, ipcMain, stockURL, suffix, preflight,
        getAltURL: () => viewer?.url, getCoatURL,
        getLease: () => gate.lease});
    }
  };
}
module.exports = {createWardrobe, createGate};
