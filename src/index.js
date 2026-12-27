import { enabledFor } from './christmas.js';
import {ensureBody} from './body.mjs';
import {trackStops} from './turn-stop.mjs';
import {localAgent} from './local-agent.mjs';
import { readFile, access } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startViewer } from './viewer-server.js';
import {localChat} from './local-chat.mjs';
import {personaLink} from './persona-link.mjs';
import {publishDialogue} from './dialogue.mjs';
import {createActivity} from './activity.js';
import { createBalance } from './balance.mjs';
import { startBridgePublisher } from './bridge.mjs';
import { createFileLogger } from './log-file.mjs';
import { launchDesktopPet, prepareAssets } from './provision.mjs';
import { closeLegacyDesktop, readDesktopRegistration } from './legacy-desktop.js';
import { electronBinaryPath, electronCacheDir } from './electron-binary.mjs';

export const name = 'deepseek-live2d';
export const inject = ['webServer', 'credentials'];

async function exists(file) {
  try { await access(file); return true; } catch { return false; }
}

/**
 * 解析模型与 Core 的位置。
 *
 * 优先级：显式 config > DSH_LIVE2D_CONFIG 指向的配置文件 > 约定目录
 *   ~/.dsh/live2d/config.json
 *   ~/.dsh/live2d/deepseek-chan/大肥鱼.model3.json
 *   ~/.dsh/live2d/live2dcubismcore.min.js
 *
 * 这样用户按「装插件 → npx dsh-live2d-fetch-model → 放 Core」三步做完，
 * 再打开 DSH 就能直接看到桌宠，不必手写配置文件。
 */
export async function resolveModelConfig(config = {}, { env = process.env, home = homedir() } = {}) {
  const dir = path.join(home, '.dsh', 'live2d');
  const configFile = config.configFile || env.DSH_LIVE2D_CONFIG || path.join(dir, 'config.json');

  let local = {};
  try {
    local = JSON.parse(await readFile(configFile, 'utf8'));
  } catch (error) {
    // 配置文件不存在是正常的零配置路径；其它错误（坏 JSON、权限）要让人看见。
    if (error.code !== 'ENOENT') throw new Error(`无法读取 Live2D 配置 ${configFile}：${error.message}`);
  }

  const merged = { ...local, ...config };

  if (!merged.modelFile) {
    const candidates = [
      path.join(dir, 'deepseek-chan', '大肥鱼.model3.json'),
      // 下载脚本解压出来的是大写的 DeepSeek-chan，区分大小写的文件系统上必须单独列出。
      path.join(dir, 'DeepSeek-chan', '大肥鱼.model3.json'),
      path.join(dir, 'model', 'DeepSeek-chan', '大肥鱼.model3.json'),
    ];
    merged.modelFile = (await Promise.all(candidates.map(async p => ((await exists(p)) ? p : null)))).find(Boolean);
  }
  if (!merged.coreFile) {
    const core = path.join(dir, 'live2dcubismcore.min.js');
    if (await exists(core)) merged.coreFile = core;
  }
  return { configDir: dir, configFile, local: merged };
}

export async function apply(ctx,config={}){
  return applyInState(ctx,config,path.join(homedir(),'.dsh','live2d'));
}

export async function applyInState(ctx,config,state){
  if (ctx.webServer.host && ctx.webServer.host !== '127.0.0.1') throw new Error('Live2D 私有模型仅支持监听 127.0.0.1 的 DSH 宿主');
  // Each activation owns its pending work, never an already detached desktop.
  const controller = new AbortController();
  const releases = [];
  let closing;
  function dispose() {
    if (controller.signal.aborted) return closing;
    controller.abort();
    closing = Promise.all(releases.splice(0).reverse().map(async release => release()));
    return closing;
  }
  ctx.effect(() => dispose);
  try {
    await activate(ctx, config, state, controller.signal, releases);
  } catch (error) {
    try { await dispose(); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], error.message); }
    throw error;
  }
}

async function activate(ctx, config, state, signal, releases) {
  const pluginRoot = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
  // 宿主侧的日志也落盘：Electron 下载失败、模型下载失败都只发生在这里

  const log = createFileLogger({ home:state,name:'host' }).log;
  let { configDir, configFile, local } = await resolveModelConfig({...config,configFile:path.join(state,'config.json'),overlay:config.overlay===true,autoFetchModel:config.autoFetchModel!==false});
  if (signal.aborted) return;

  // 首次安装的机器上没有模型：这里自动补齐（Core 受授权限制，只能提示用户自己放）。
  // 已经装好的机器上这一步只是两次文件检查，不影响启动速度。
  const assets = await prepareAssets({ pluginRoot, configDir, local, config, log });
  if (signal.aborted) return;
  if (!assets.model.ready || !assets.core.ready) throw Error("Missing local Live2D assets");

  if (!local.modelFile) local = (await resolveModelConfig({...local,configFile})).local;
  if (signal.aborted) return;
  const showOverlay=local.overlay!==false && config.overlay!==false;
  const previous = process.platform === 'win32' && !showOverlay
    ? await readDesktopRegistration(state) : null;
  if (signal.aborted) return;
  // Both publishers use the candidate's authenticated endpoint. Daily files stay private.
  configDir=state;
  local={...local,bridgeFile:path.join(state,'r22-dialogue.json'),companionFile:path.join(state,'r22-dialogue.json'),dialogueFile:path.join(state,'r21-dialogue.json')};
  const activity=createActivity();
  releases.push(() => activity.dispose());
  const bridgeFile=local.bridgeFile || path.join(configDir,'desktop-bridge.json');
  const balance=createBalance({
    lowBalance:Number(config.lowBalance??local.lowBalance??1)||1,
    resolveKey:async()=>{
      if(config.allowOnline!==true||!ctx.credentials||typeof ctx.credentials.resolve!=='function')return null;
      return ctx.credentials.resolve(config.credential||local.credential||'DEEPSEEK_API_KEY');
    },
  });
  const balanceTimer=setInterval(()=>{void balance.refresh(false);},60000);
  releases.push(() => clearInterval(balanceTimer));
  void balance.refresh(false);
  const stopBridge=bridgeFile?startBridgePublisher({activity,bridgeFile,balance,wardrobeEnabled:()=>enabledFor(state)}):()=>{};
  releases.push(stopBridge);
  let viewer;
  // An embedded overlay already shares the activity instance. Publishing
  // its own discovery file would replace the independently running pet.
  if(showOverlay) {
    viewer=await startViewer({ ...local, bridgeFile:undefined, configDir, preferencesFile:local.preferencesFile || path.join(configDir,'preferences.json'), activity });
    if (signal.aborted) return viewer.close();
    releases.push(() => viewer.close());
  }
  const dialogue=publishDialogue(local.dialogueFile||path.join(configDir,'r21-dialogue.json'));
  releases.push(() => dialogue.close());
  const companion=publishDialogue(local.companionFile||path.join(configDir,'r22-dialogue.json'),
    personaLink(ctx,()=>config.allowOnline===true&&ctx.credentials?.resolve(config.credential||local.credential||'DEEPSEEK_API_KEY')));
  releases.push(() => companion.close());
  const receive=(event,p)=>{activity.receive(event,p);dialogue.receive(event,p);companion.receive(event,p)};
  localChat(ctx,receive,companion.ready); localAgent(ctx,companion.ready);
  const stops=trackStops(ctx);
  releases.push(stops.close);
  for(const event of ['agent/status','agent/assistant-stream','agent/error']) {
    releases.push(ctx.on(event,p=>receive(event,stops.packet(event,p))));
  }
  releases.push(ctx.webServer.register({ kind: 'exact', path: '/deepseek-live2d/bootstrap', handler(req, res) {
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const payload=showOverlay?{ url: viewer.url, error: viewer.error, report: viewer.report, overlay:true }:{ overlay:false };
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload));
  } }));
  if (showOverlay || signal.aborted) return;

  // Register the route and prepare the replacement before requesting a handoff.
  const launch = async () => {
    const body = await ensureBody(state,local.autoFetchModel !== false && process.env.DSH_LIVE2D_NO_AUTOFETCH !== '1');
    if (signal.aborted) return;
    const beforeLaunch = previous ? async () => {
      await access(path.join(pluginRoot, 'desktop', 'roam.cjs'));
      await closeLegacyDesktop({stateDir: state, pluginRoot, electron: electronBinaryPath(electronCacheDir()), expected: previous, signal});
    } : undefined;
    const result = await launchDesktopPet({ pluginRoot, configFile, log, signal, beforeLaunch, env:{...process.env,
      DSH_R231_MODEL:body, DSH_R231_STATE:state, DSH_R231_FACE:local.modelFile, DSH_R231_CORE:local.coreFile || path.join(state,'live2dcubismcore.min.js')} });
    if (previous && !result.started && !signal.aborted) throw new Error(`Desktop handoff failed: ${result.reason}`);
  };
  // A failed handoff must reject activation. Keep ordinary cold starts asynchronous.
  if (previous) await launch();
  else void launch().catch(error => { if (!signal.aborted) log(`[live2d] 桌宠启动失败：${error?.message || error}`); });
}
