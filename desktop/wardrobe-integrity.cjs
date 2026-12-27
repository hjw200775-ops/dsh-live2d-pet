'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Only fingerprints of the locally supplied set. Never trust a manifest next to the files.
const assets = [
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_00.png', 6834209, '9845b746f7defb0202b7027cd15f7064b1e4d47676ff09429cce875ca73f5869'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_01.png', 6589548, 'c74038bcfe0118932c7ac88631fd38f3b98550092e875ae5b655501b878981f6'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_02.png', 7237223, '120e0bb240e9672d4902c9aa8189a440b781916f6eb962e48108de4be9679360'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_03.png', 6309883, '779aab5128bf641d0fc6e094357f8de33192fadacf68bd733b3438774bc75e1b'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_04.png', 6381418, '15af0fbf027a394db11391aec5b10ea2aa4cadfabce40e84679c1211717bf1de'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_05.png', 9329020, 'e194226c3846b613eeb1aed4d1e3e1f51d262b8440f5331d9307ce740e47cd8b'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_06.png', 7558968, '57f2c915be914c74b11af863cd77574fdb3275c9f230fce5ba407943a88a4041'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_07.png', 10596928, '722f1eae1bb9d9a55b0e4cbd3815d3209f4c215483c0d82c12b2104a01f71813'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_08.png', 727152, '7e2ee3566ae2ed3c7f9845c1e414fc999fdeb80bc15a9fe3cf30859877c0bd97'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_09.png', 4699528, '97eb10804bbdf66f3eb354d74b6250386e94a652f15dc82dc1474ae1ae4c7224'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.4096/texture_10.png', 6419104, '8cbbfd973b77ca4fbc8baefcbeec55c39e1fa8e4ecd281bc64860017872fd23e'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.cdi3.json', 18827, 'cd3fbb7e48c207e7f917a100d98fa9a8ab80ca82c6fb4993b7238c3ea65f2559'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.moc3', 6055680, 'a17ccae7d7e037391cf49734a4fc8f88dad1a5a440f1c6f59914beb82a5066bf'],
  ['elder/sdk/Elder-Festive-Seat-Support-Native.physics3.json', 7971, 'c2e6bffc05f3f53b0cc23a13563241b68a67120a028828b4ededeed41642a3be'],
  ['elder/sdk/holiday.model3.json', 900, 'fa44e3f7f908f1fef689c990d5448e61f700d625512318088bfb9aa1b9d0dd5d'],
  ['renderer/assets/hat-1.png', 234259, 'dbc727407ce7dbf72945816dccfecdb7a1514eb8e904d6f7831b70f532da8c3a'],
  ['renderer/assets/hat-2.png', 232203, '33acca26a6b4e0ccb3c7051e16630be91ea8e1be70ebcb989243c3d89c04c34a'],
  ['src/runtime/coat-1.mjs', 779888, '6bff23b264241643efb71238e7e7215213d536548e9178e4d0d2e7be6ab36e6a'],
  ['src/runtime/coat-2.mjs', 204793, '5666de646962866470235faef2967a635cae8a765573adbebcebd237afc754c4'],
];

const directories = new Map();
for (const [key] of assets) {
  let parent = '';
  for (const name of key.split('/')) {
    if (!directories.has(parent)) directories.set(parent, new Set());
    directories.get(parent).add(name);
    parent = parent ? parent + '/' + name : name;
  }
}

function plainDirectory(dir) {
  const entry = fs.lstatSync(dir);
  return entry.isDirectory() && !entry.isSymbolicLink() &&
    path.relative(dir, fs.realpathSync.native(dir)) === '';
}

function matches(file, size, digest, buffer) {
  const before = fs.lstatSync(file, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n || before.size !== BigInt(size) ||
      path.relative(file, fs.realpathSync.native(file)) !== '') return false;
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
  const fd = fs.openSync(file, flags);
  try {
    const sameFile = stat => stat.isFile() && stat.nlink === 1n &&
      stat.dev === before.dev && stat.ino === before.ino &&
      stat.size === before.size && stat.mtimeNs === before.mtimeNs;
    if (!sameFile(fs.fstatSync(fd, { bigint: true }))) return false;
    const hash = createHash('sha256');
    for (let remaining = size; remaining > 0;) {
      const count = fs.readSync(fd, buffer, 0, Math.min(buffer.length, remaining), null);
      if (!count) return false;
      hash.update(buffer.subarray(0, count));
      remaining -= count;
    }
    return hash.digest('hex') === digest && sameFile(fs.lstatSync(file, { bigint: true }));
  } finally {
    fs.closeSync(fd);
  }
}

// Synchronous activation preflight only. Never call from a frame or pointer loop.
function verifyWardrobe(root) {
  const invalid = { ok: false, reason: 'invalid' };
  if (typeof root !== 'string' || !path.isAbsolute(root) ||
      path.basename(root) !== 'wardrobe-xmas' || root.split(path.sep).includes('..') ||
      (process.platform === 'win32' && (!/^[a-z]:[\\/]/i.test(root) ||
        root.slice(2).includes(':') || root.split(/[\\/]/).some(name => /[. ]$/.test(name))))) {
    return invalid;
  }
  const base = path.resolve(root);
  let checkingRoot = true;
  try {
    const drive = path.parse(base).root;
    let dir = drive;
    for (const name of base.slice(drive.length).split(path.sep)) {
      dir = path.join(dir, name);
      if (!plainDirectory(dir)) return invalid;
    }
    checkingRoot = false;
    for (const [key, expected] of directories) {
      const folder = path.join(base, key);
      if (!plainDirectory(folder)) return invalid;
      const names = fs.readdirSync(folder);
      if (names.length !== expected.size || names.some(name => !expected.has(name))) return invalid;
    }
    const buffer = Buffer.allocUnsafe(256 * 1024);
    for (const [key, size, digest] of assets) {
      if (!matches(path.join(base, key), size, digest, buffer)) return invalid;
    }
    return { ok: true, reason: 'ready' };
  } catch (err) {
    return checkingRoot && err.code === 'ENOENT' ? { ok: false, reason: 'missing' } : invalid;
  }
}

const hashes = Object.freeze(Object.fromEntries(
  assets.map(([key, , digest]) => [key, digest.toUpperCase()])
));
const assetsByPath = Object.freeze(Object.fromEntries(
  assets.map(([key, size, sha256]) => [key, Object.freeze({size,sha256})])
));
module.exports = { verifyWardrobe, hashes, assetsByPath };
