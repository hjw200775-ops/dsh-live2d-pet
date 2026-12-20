#!/usr/bin/env node
/**
 * 手动启动一次独立桌面窗口（不随 DSH 自动启动）。
 *
 *   npx dsh-live2d-desktop
 *
 * Electron 运行时会自动准备（缓存于 ~/.dsh/live2d/electron/v<版本>，只需一次）。
 */
import { desktopWorkDir } from '../src/launch-desktop.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureElectronBinary } from '../src/electron-binary.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..');
const main = path.join(pluginRoot, 'desktop', 'roam.cjs');
const {resolveModelConfig} = await import('../src/index.js');
const {ensureBody} = await import('../src/body.mjs');
const {configDir,local} = await resolveModelConfig();
if (!local.modelFile || !local.coreFile) throw Error('Run dsh-live2d-setup and import Cubism Core first');
const bodyFile = await ensureBody(configDir,local.autoFetchModel !== false && process.env.DSH_LIVE2D_NO_AUTOFETCH !== '1');
// The CLI stays alive until the pet exits. Move the parent out of the package too.
const cwd = desktopWorkDir(pluginRoot, configDir);
process.chdir(cwd);
const log = message => console.log(message);

let electron;
try {
  ({ electron } = await ensureElectronBinary({ log }));
} catch (error) {
  console.error(`Electron 准备失败：${error?.message || error}`);
  console.error('国内网络可以设 $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/" 后重试。');
  process.exit(1);
}

const env = { ...process.env, DSH_R231_STATE:configDir, DSH_R231_FACE:local.modelFile, DSH_R231_CORE:local.coreFile };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, [main,bodyFile,'--personal'], { stdio: 'inherit', cwd, env });
child.on('exit', code => process.exit(code ?? 0));
