'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {gunzipSync} = require('node:zlib');

// Read only the previously reviewed local archive. No extraction to disk,
// package entry point, lifecycle scripts, dynamic paths or network fallback.
const archiveName = 'wardrobe-runtime-0.8.3.tgz';
const fingerprint = '843f1e3500be391e4b8bdfaa495431b52700b0d0fef9864820e13239ba9444d9';
const length = 372880;
const routes = new Map();
function register(prefix, names, elder) {
  for (const name of names) {
    const key = 'runtime/' + name + '.mjs';
    routes.set('package/' + prefix + key, {key, elder});
  }
}
register('elder/src/', ['attachment','base-layers','fusion','groups','neck','perch',
  'pose-roster','seat-transfer','tap-layers'], true);
register('src/', ['affine','body-render-ownership','coat-front','coat-live',
  'follow-attachment','fusion','integration','perch'], false);
routes.set('package/renderer/seat.html', {key:'index.html', elder:false});

function readRuntime(dir) {
  const file = path.join(dir, archiveName);
  let fd;
  try {
    const entry = fs.lstatSync(file);
    if (!entry.isFile() || entry.nlink !== 1 || entry.size !== length ||
        path.relative(file, fs.realpathSync.native(file))) return null;
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    const current = fs.fstatSync(fd);
    if (current.ino !== entry.ino || current.dev !== entry.dev || current.size !== length) return null;
    const bytes = Buffer.alloc(length + 1);
    if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== length) return null;
    const archive = bytes.subarray(0, length);
    if (createHash('sha256').update(archive).digest('hex') !== fingerprint) return null;
    // Only the pinned npm tarball reaches this point. Ignore every other member.
    const tar = gunzipSync(archive, {maxOutputLength: 2 * 1024 * 1024});
    const stock = new Map(), elder = new Map();
    for (let i = 0; i + 512 <= tar.length && tar[i];) {
      const name = tar.toString('utf8', i, i + 100).split('\0')[0];
      const size = parseInt(tar.toString('ascii', i + 124, i + 136), 8);
      if (!Number.isSafeInteger(size) || size < 0 || i + 512 + size > tar.length) return null;
      const route = routes.get(name);
      if (route) {
        if (tar[i + 156] !== 48) return null;
        (route.elder ? elder : stock).set(route.key, tar.subarray(i + 512, i + 512 + size));
      }
      i += 512 + Math.ceil(size / 512) * 512;
    }
    if (stock.size + elder.size !== routes.size) return null;
    return (key, useElder) => (useElder ? elder : stock).get(key);
  } catch { return null; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}
module.exports = {readRuntime, runtimeIdentity:Object.freeze({size:length,sha256:fingerprint})};
