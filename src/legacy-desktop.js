import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function readDesktopRegistration(stateDir) {
  let record;
  try {
    record = JSON.parse(await readFile(path.join(stateDir, 'r22-dialogue.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return null;
    throw new Error('Unable to read desktop registration');
  }
  if (!record || !Number.isInteger(record.pid) || record.pid <= 0 ||
      !Number.isInteger(record.port) || record.port < 1 || record.port > 65535 ||
      typeof record.token !== 'string' || !/^[0-9a-f]{48}$/.test(record.token)) return null;
  return { pid: record.pid, port: record.port, token: record.token };
}

export async function closeLegacyDesktop({
  stateDir, pluginRoot, electron, platform = process.platform,
  hostPid = process.pid, timeoutMs = 5000, expected, signal,
}) {
  for (const value of [stateDir, pluginRoot, electron]) {
    if (typeof value !== 'string' || !path.isAbsolute(value)) {
      throw new TypeError('Expected absolute paths');
    }
  }
  if (!Number.isInteger(hostPid) || hostPid <= 0) throw new TypeError('Invalid host PID');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 10000) {
    throw new RangeError('timeoutMs must be an integer from 100 to 10000');
  }
  if (platform !== 'win32' || signal?.aborted) return 'skipped';
  const record = await readDesktopRegistration(stateDir);
  if (signal?.aborted || !record) return 'skipped';
  if (expected && (record.pid !== expected.pid || record.port !== expected.port || record.token !== expected.token)) {
    throw new Error('Desktop registration changed during startup');
  }

  const ps = path.win32.resolve(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = path.join(pluginRoot, 'scripts', 'close-owned-pet.ps1');
  const entry = path.join(pluginRoot, 'desktop', 'roam.cjs');
  return new Promise((resolve, reject) => {
    execFile(ps, ['-NoProfile', '-NonInteractive', '-File', script,
      '-PetId', String(record.pid), '-HostId', String(hostPid), '-Port', String(record.port),
      '-ElectronPath', electron, '-EntryPath', entry, '-TimeoutMs', String(timeoutMs)],
    { shell: false, windowsHide: true, timeout: timeoutMs + 3500 }, error => {
      if (!error) return resolve('closed');
      if (error.code === 3) return resolve('skipped');
      if (error.code === 4 || error.code === 'ETIMEDOUT' ||
          (error.killed === true && typeof error.code !== 'number')) {
        return reject(new Error('Desktop close timed out'));
      }
      reject(new Error('Unable to close desktop process'));
    });
  });
}
