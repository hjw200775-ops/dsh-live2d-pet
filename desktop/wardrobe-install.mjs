import * as fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inflateRaw} from 'node:zlib';
import {promisify} from 'node:util';
import integrity from './wardrobe-integrity.cjs';
import bindings from './wardrobe-runtime.cjs';

const url = 'https://github.com/hjw200775-ops/dsh-live2d-pet/releases/download/v0.8.4/DeepSeek-chan_Christmas-Wardrobe_for_DSH-v0.8.4.zip';
const bytes = 72_922_539;
const digest = 'e83197ff97b5b9af4924adbf9205b98656862d349857ea38b93fe76229de4460';
const redirectHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const archive = 'wardrobe-runtime-0.8.3.tgz';
const directory = 'wardrobe-xmas';
export const managedWardrobe = 'wardrobe-installed-v1';
const readme = 'README-安装说明.txt';
const expected = new Map(Object.entries(integrity.assetsByPath).map(([name, spec]) => [directory+'/'+name, spec]));
expected.set(archive, bindings.runtimeIdentity);
const inflate = promisify(inflateRaw);
const hash = data => createHash('sha256').update(data).digest('hex');

function failure(code) {
  return Object.assign(new Error(code), {code});
}

export async function downloadWardrobe({fetchImpl = fetch, signal, onBytes}) {
  let timer;
  const idle = new AbortController();
  const combined = AbortSignal.any([signal, idle.signal]);
  const renew = () => {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(), 30_000);
    timer.unref();
  };
  try {
    let address = new URL(url);
    let response;
    for (let count = 0; count <= 3; count++) {
      renew();
      response = await fetchImpl(address, {signal:combined, redirect:'manual', credentials:'omit'});
      if (![301,302,303,307,308].includes(response.status)) break;
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location || count === 3) throw failure('network');
      address = new URL(location, address);
      if (address.protocol !== 'https:' || !redirectHosts.has(address.hostname) ||
          address.port || address.username || address.password || address.hash) throw failure('network');
    }
    const declared = response.headers.get('content-length');
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw failure('network');
    }
    if (declared !== null && declared !== String(bytes)) {
      await response.body.cancel();
      throw failure('invalid');
    }
    const data = Buffer.allocUnsafe(bytes);
    let received = 0;
    let reported = 0;
    for await (const chunk of response.body) {
      renew();
      combined.throwIfAborted();
      if (received + chunk.byteLength > bytes) throw failure('invalid');
      data.set(chunk, received);
      received += chunk.byteLength;
      if (received - reported >= 512*1024 || received === bytes) {
        reported = received;
        onBytes(received, bytes);
      }
    }
    if (received !== bytes) throw failure('invalid');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// The pinned ZIP has ordinary contiguous ZIP32 entries and no extra
// members. Validate the structure before writing and cap every inflate.
export async function extractWardrobe(data, target, signal, table = expected) {
  const end = data.length - 22;
  const invalid = () => { throw failure('invalid'); };
  if (end < 0 || data.readUInt32LE(end) !== 0x06054b50 ||
      data.readUInt32LE(end+4) || data.readUInt16LE(end+20)) invalid();
  const count = data.readUInt16LE(end+10);
  const central = data.readUInt32LE(end+16);
  if (count !== table.size+1 || data.readUInt16LE(end+8) !== count ||
      central + data.readUInt32LE(end+12) !== end) invalid();
  let cursor = central;
  let local = 0;
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted();
    if (cursor+46 > end || data.readUInt32LE(cursor) !== 0x02014b50) invalid();
    const flags = data.readUInt16LE(cursor+8);
    const method = data.readUInt16LE(cursor+10);
    const crc = data.readUInt32LE(cursor+16);
    const compressed = data.readUInt32LE(cursor+20);
    const size = data.readUInt32LE(cursor+24);
    const names = data.readUInt16LE(cursor+28);
    const extra = data.readUInt16LE(cursor+30);
    const comments = data.readUInt16LE(cursor+32);
    const kind = (data.readUInt32LE(cursor+38) >>> 28);
    if ((flags & ~0x800) || (method !== 0 && method !== 8) || (kind !== 0 && kind !== 8) ||
        (data.readUInt32LE(cursor+38)&0x410) || data.readUInt16LE(cursor+34) ||
        cursor+46+names+extra+comments > end || data.readUInt32LE(cursor+42) !== local ||
        local+30 > central || data.readUInt32LE(local) !== 0x04034b50) invalid();
    const name = data.subarray(cursor+46,cursor+46+names).toString('utf8');
    if (name.includes('\\') || name.includes(':') || name.split('/').some(part=>!part||part==='.'||part==='..')) invalid();
    const spec = table.get(name);
    const documentation = name === readme;
    if (seen.has(name) || (!spec && !documentation) || (spec && size !== spec.size) ||
        (documentation && size > 8192) || (method === 0 && compressed !== size)) invalid();
    seen.add(name);
    if (data.readUInt16LE(local+6) !== flags || data.readUInt16LE(local+8) !== method ||
        data.readUInt32LE(local+14) !== crc || data.readUInt32LE(local+18) !== compressed ||
        data.readUInt32LE(local+22) !== size || data.readUInt16LE(local+26) !== names ||
        !data.subarray(cursor+46,cursor+46+names).equals(data.subarray(local+30,local+30+names))) invalid();
    const start = local+30+names+data.readUInt16LE(local+28);
    if (start+compressed > central) invalid();
    local = start+compressed;
    cursor += 46+names+extra+comments;
    if (documentation) continue;
    const raw = data.subarray(start,local);
    const content = method === 8 ? await inflate(raw,{maxOutputLength:size}) : raw;
    signal.throwIfAborted();
    if (content.length !== size || hash(content) !== spec.sha256) invalid();
    const file = path.join(target,...name.split('/'));
    await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,content,{flag:'wx'});
  }
  if (cursor !== end || local !== central) invalid();
}

async function exists(file) {
  try { await fs.lstat(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function directoryIdentity(root) {
  const entry = await fs.lstat(root);
  if (!entry.isDirectory() || entry.isSymbolicLink() ||
      path.relative(root,await fs.realpath(root))) throw failure('conflict');
  return entry;
}

function sameDirectory(a,b) { return a.dev === b.dev && a.ino === b.ino; }

async function inspect(root) {
  await directoryIdentity(root);
  const outfit = integrity.verifyWardrobe(path.join(root,directory));
  const runtime = !!bindings.readRuntime(root);
  if (outfit.reason === 'invalid' || (!runtime && await exists(path.join(root,archive)))) throw failure('conflict');
  return {outfit:outfit.ok,runtime};
}

export function createWardrobeInstaller({root, notify, isEnabled, fetchImpl}) {
  let active;
  let controller;
  async function install(signal) {
    let stage, stageIdentity;
    try {
      signal.throwIfAborted();
      if (!isEnabled()) return false;
      const finalPath = path.join(root,managedWardrobe);
      const rootIdentity = await directoryIdentity(root);
      const managed = await exists(finalPath) ? await inspect(finalPath) : null;
      if (managed && (!managed.outfit || !managed.runtime)) throw failure('conflict');
      const existing = managed ?? await inspect(root);
      if (!existing.outfit || !existing.runtime) {
        notify({state:'downloading',received:0,total:bytes});
        const data = await downloadWardrobe({fetchImpl, signal,
          onBytes:(received,total)=>notify({state:'downloading',received,total})});
        notify({state:'checking'});
        signal.throwIfAborted();
        if (data.length !== bytes || hash(data) !== digest) throw failure('invalid');
        if (!sameDirectory(rootIdentity,await directoryIdentity(root))) throw failure('conflict');
        stage = await fs.mkdtemp(path.join(root,'.wardrobe-install-'));
        stageIdentity = await directoryIdentity(stage);
        await extractWardrobe(data,stage,signal);
        if (!bindings.readRuntime(stage) || !integrity.verifyWardrobe(path.join(stage,directory)).ok) throw failure('invalid');
        if (!sameDirectory(rootIdentity,await directoryIdentity(root)) ||
            !sameDirectory(stageIdentity,await directoryIdentity(stage)) || await exists(finalPath)) throw failure('conflict');
        signal.throwIfAborted();
        if (!isEnabled()) throw failure('cancelled');
        notify({state:'committing'});
        // Both verified parts become visible together on the same volume.
        await fs.rename(stage,finalPath);
        stage = undefined;
        const final = await inspect(finalPath);
        if (!final.outfit || !final.runtime) throw failure('invalid');
      }
      notify({state:'installed'});
      return true;
    } catch (error) {
      const code = signal.aborted ? 'cancelled' :
        ['invalid','conflict','cancelled','network'].includes(error.code) ? error.code :
        error.code === 'EEXIST' ? 'conflict' : (typeof error.code === 'string' && error.code.startsWith('E')) ? 'filesystem' : 'network';
      notify({state:code});
      return false;
    } finally {
      if (stage && stageIdentity && path.dirname(stage) === root && path.basename(stage).startsWith('.wardrobe-install-')) {
        try {
          if (!sameDirectory(stageIdentity,await directoryIdentity(stage))) throw failure('conflict');
          await fs.rm(stage,{recursive:true,force:true,maxRetries:2});
        }
        catch { notify({state:'filesystem'}); }
      }
    }
  }
  return {
    start() {
      if (active) return active;
      controller = new AbortController();
      const {signal} = controller;
      active = install(signal).finally(()=>{active=undefined;controller=undefined;});
      return active;
    },
    get active() { return active !== undefined; },
    cancel() { controller?.abort(); },
    async cancelAndWait() {
      const pending = active;
      controller?.abort();
      await pending;
    }
  };
}
