'use strict';

const SHAPES = ['default', 'type1', 'type2'];
const APPEARANCES = ['original', 'festive'];
const COAT_BY_SHAPE = { type1: '-coat1', type2: '-coat2' };

function validateTarget(target) {
  if (!target || typeof target !== 'object') throw new Error('target must be an object');
  if (!SHAPES.includes(target.shape)) throw new Error('invalid shape');
  if (!APPEARANCES.includes(target.appearance)) throw new Error('invalid appearance');
}

async function boot({ pet, desk, ipcMain, stockURL, getAltURL, suffix, preflight, timeoutMs = 24000 }) {
  if (!pet || !pet.webContents || typeof pet.on !== 'function') throw new Error('pet BrowserWindow required');
  if (!ipcMain || typeof ipcMain.on !== 'function' || typeof ipcMain.off !== 'function') throw new Error('ipcMain required');
  if (!desk || typeof desk.bindLooks !== 'function') throw new Error('desk.bindLooks required');
  if (typeof suffix !== 'string') throw new Error('suffix must be a string');
  if (typeof preflight !== 'function') throw new Error('preflight must be a function');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('timeoutMs must be a positive number');
  const parsed = new URL(stockURL);
  if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') throw new Error('only trusted local http origins allowed');

  const records = new WeakMap();
  let generationCounter = 0;
  let showInFlight = false;

  function buildURL(rec, generation) {
    const festive = rec.appearance === 'festive';
    const useAlt = festive && rec.shape === 'default';
    const url = new URL(useAlt ? getAltURL() : stockURL);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw new Error('invalid viewer origin');
    url.hash = url.hash + suffix + (festive ? COAT_BY_SHAPE[rec.shape] || '' : '');
    url.searchParams.set('generation', String(generation));
    return url.toString();
  }

  function navigate(navURL) {
    const wc = pet.webContents;
    return new Promise((resolve, reject) => {
      let settled = false;
      let loadDone = false;
      let signalDone = false;

      const cleanup = () => {
        if (timer !== null) clearTimeout(timer);
        ipcMain.off('perch-rendered', onSignal);
        wc.off('did-fail-load', onFailLoad);
        wc.off('render-process-gone', onGone);
        wc.off('destroyed', onDestroyed);
        pet.off('closed', onDestroyed);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };
      const progress = () => {
        if (loadDone && signalDone) {
          settled = true;
          cleanup();
          resolve();
        }
      };

      const onSignal = (event) => {
        if (event.sender !== wc) return;
        let frame;
        try {
          frame = event.senderFrame;
        } catch {
          return;
        }
        if (!frame || (typeof frame.isDestroyed === 'function' && frame.isDestroyed())) return;
        let mainFrame;
        try {
          mainFrame = wc.mainFrame;
        } catch {
          return;
        }
        if (frame !== mainFrame) return;
        let frameURL;
        try {
          frameURL = frame.url;
        } catch {
          return;
        }
        if (frameURL !== navURL) return;
        signalDone = true;
        progress();
      };
      const onFailLoad = (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (!isMainFrame || validatedURL !== navURL) return;
        fail(new Error('load failed (' + errorCode + '): ' + errorDescription));
      };
      const onGone = () => fail(new Error('renderer process gone'));
      const onDestroyed = () => fail(new Error('window destroyed'));
      let timer = null;

      ipcMain.on('perch-rendered', onSignal);
      wc.on('did-fail-load', onFailLoad);
      wc.on('render-process-gone', onGone);
      wc.on('destroyed', onDestroyed);
      pet.on('closed', onDestroyed);
      timer = setTimeout(() => fail(new Error('navigation timed out')), timeoutMs);

      Promise.resolve().then(() => wc.loadURL(navURL)).then(
        () => {
          loadDone = true;
          progress();
        },
        (err) => fail(err instanceof Error ? err : new Error(String(err)))
      );
    });
  }

  async function stage(target) {
    validateTarget(target);
    await preflight(target);
    const rec = { shape: target.shape, appearance: target.appearance, disposed: false };
    const handle = {
      dispose() {
        rec.disposed = true;
      },
    };
    records.set(handle, rec);
    return handle;
  }

  async function show(handle, target) {
    if (showInFlight) throw new Error('a show is already in progress');
    const rec = records.get(handle);
    if (!rec) throw new Error('unknown handle');
    if (rec.disposed) throw new Error('handle is disposed');
    // Stock shape changes are applied by the ordinary live parameter feed.
    if (target?.appearance === 'original' && rec.appearance === 'original') rec.shape = target.shape;
    if (target !== undefined) {
      validateTarget(target);
      if (target.shape !== rec.shape || target.appearance !== rec.appearance) throw new Error('target does not match handle');
    }
    const wc = pet.webContents;
    if (!wc || wc.isDestroyed()) throw new Error('window destroyed');

    const generation = ++generationCounter;
    const navURL = buildURL(rec, generation);
    showInFlight = true;
    try {
      await navigate(navURL);
    } finally {
      showInFlight = false;
    }
  }

  // Start the stock route before receiving the first authenticated activity packet.
  const initialHandle = await stage({shape: desk.look.shape, appearance: 'original'});
  await pet.loadURL(stockURL + suffix);
  await desk.bindLooks({stage, show, initialHandle});
}

module.exports = boot;
