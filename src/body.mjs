import path from 'node:path';
import { mkdtemp, mkdir, rename, rm, stat } from 'node:fs/promises';
import { buildUrl, download, extractZip, sha256Hex } from '../scripts/fetch-model.mjs';

export const digest = 'c4e41d96661336a6be964e4b536ca87cd26935f7c80ba14ca62628e043302819';
export async function ensureBody(dir, allowDownload = true, fetchBody = download) {
  const target = path.join(dir, 'body-0.8.0');
  const entry = path.join(target, 'model', 'model.model3.json');
  if ((await stat(entry).catch(() => null))?.isFile()) return entry;
  if (!allowDownload) throw Error('RC3 body missing and autoFetchModel is disabled');
  const data = await fetchBody(buildUrl('v0.8.0', 'RC3-body-0.8.0.zip'));
  if (sha256Hex(data) !== digest) throw Error('RC3 body SHA-256 mismatch');
  await mkdir(dir, {recursive:true});
  const temp = await mkdtemp(path.join(dir, '.body-'));
  try {
    await extractZip(data, temp);
    try { await rename(temp, target); }
    catch (error) { if (!(await stat(entry).catch(() => null))?.isFile()) throw error; }
    await stat(entry);
    return entry;
  } finally { await rm(temp, {recursive:true, force:true}); }
}
