'use strict';

const path = require('node:path');

function isInside(root, candidate) {
  const rel = path.relative(root, candidate);
  if (rel === '') return true;
  if (path.isAbsolute(rel)) return false;
  return rel !== '..' && !rel.startsWith('..' + path.sep);
}

function chooseWorkDir(root, candidates) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) {
    throw new TypeError('root must be an absolute path');
  }
  if (!Array.isArray(candidates)) {
    throw new TypeError('candidates must be an array');
  }
  const normalizedRoot = path.normalize(root);
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.trim() === '' || !path.isAbsolute(candidate)) {
      continue;
    }
    const normalized = path.normalize(candidate);
    if (!isInside(normalizedRoot, normalized)) {
      return normalized;
    }
  }
  throw new RangeError('no safe candidate');
}

module.exports = { chooseWorkDir };
