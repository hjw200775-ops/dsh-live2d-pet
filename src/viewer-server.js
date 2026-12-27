import { createServer } from 'node:http';
import { readFile, realpath, mkdir, writeFile, rename, rm, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { inspectModel } from './model.js';
import { authoredMotion } from './runtime/authored-motions.mjs';
import {createPreferences} from './preferences.js';
import {resolve as activityMode} from './activity-priority.js';
import {createActivity} from './activity.js';

const require = createRequire(import.meta.url);
const renderer = fileURLToPath(new URL('../renderer/', import.meta.url));
const mime = name => name.endsWith('.json') ? 'application/json; charset=utf-8' : name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : name.endsWith('.js') || name.endsWith('.mjs') ? 'text/javascript; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';

export async function startViewer(config) {
  const ownsActivity=!config.activity;if(ownsActivity)config.activity=createActivity();
  const token = randomBytes(24).toString('hex');
  let lastNativeActivity=0,nativeMode='idle',toolUntil=0;
  // A legacy host may continue reporting a failed agent for six seconds.
  // Keep aggregate counts authoritative but follow new streamed replies.
  let heldCount=null,resumed=false,dialogueMode='idle';
  // The dialogue publisher flushes every 85 ms. A retry can go from
  // running to zero before the new finish reason reaches this channel.
  let retryTimer;
  function clearRetry(){
    clearTimeout(retryTimer);
    retryTimer=undefined;
  }
  function waitForFinish(){
    if(retryTimer)return;
    retryTimer=setTimeout(()=>{
      retryTimer=undefined;
      if(heldCount!==0||!resumed)return;
      nativeMode=dialogueMode='idle';
      config.onDialogue?.({mode:'idle',activityOnly:true});
      config.activity?.ingest?.({mode:'idle',activeCount:0});
    },170);
  }
  const bridgeToken = config.bridgeFile ? randomBytes(24).toString('hex') : '';
  const preferences=await createPreferences(config.preferencesFile);
  const streams=new Set();let telemetry=null;
  const { hashes } = require('../desktop/wardrobe-integrity.cjs');
  const validAsset = (key, bytes) => config.wardrobe?.ready &&
    createHash('sha256').update(bytes).digest('hex').toUpperCase() === hashes[key];
  let state, portrait, failure;
  try {
    if (!config.modelFile) throw new Error(
      '缺少 Live2D 模型。\n\n' +
      '· 首次启动会自动下载（约 48 MB）；下载失败时可以手动取模型包：\n' +
      '  https://github.com/hjw200775-ops/dsh-live2d-pet-/releases\n' +
      '· 解压后应得到：~/.dsh/live2d/DeepSeek-chan/大肥鱼.model3.json',
    );
    if (!config.coreFile) throw new Error(
      '缺少 Live2D Cubism Core（live2dcubismcore.min.js）。\n\n' +
      '· Core 有独立授权、不随插件分发，需从官网下载（免费）：\n' +
      '  https://www.live2d.com/en/sdk/download/web/\n' +
      `· 下载后放到：${config.configDir || '~/.dsh/live2d'}/live2dcubismcore.min.js`,
    );
    if (!path.isAbsolute(config.modelFile) || !path.isAbsolute(config.coreFile)) throw new Error('modelFile 和 coreFile 必须使用绝对路径');
    state = await inspectModel(config.modelFile, config.festiveBody ? bytes => {
      if (!validAsset('elder/sdk/holiday.model3.json', bytes)) throw new Error('Invalid wardrobe manifest');
    } : undefined);
    if (config.portraitFile) portrait = await inspectModel(config.portraitFile);
    config.coreFile = await realpath(config.coreFile);
  } catch (e) {
    // 文件在但读不了（被移走 / 权限）时也给人话，而不是裸 ENOENT。
    failure = e.code === 'ENOENT'
      ? `找不到文件：${e.path || e.message}\n\n请确认模型与 Core 都在 ~/.dsh/live2d 下，或修正 config.json 里的路径。`
      : e.message;
  }
  const staticFiles = new Map(['index.html', 'viewer.js', 'style.css', 'cubism-color.js'].map(n => [n, path.join(renderer, n)]));
  // 运行时模块整目录放行：以前是逐个 set，加了新模块忘了登记就会让整个渲染器 import 失败
  if(config.seatPreview){
    staticFiles.set('index.html',path.join(renderer,'seat.html'));
    for(const n of ['settings.html','settings.js'])staticFiles.set(n,path.join(renderer,n));
  }
  if(config.a12) config.a12.forEach((file,i)=>staticFiles.set('a12-'+i+'.moc3',file));
  staticFiles.set('runtime/balance.mjs', fileURLToPath(new URL('./balance.mjs', import.meta.url)));
  staticFiles.set('assets/petpat.webp', path.join(renderer, 'assets', 'petpat.webp'));
  {
    const runtimeDir = fileURLToPath(new URL('./runtime/', import.meta.url));
    for (const name of await readdir(runtimeDir)) {
      if (name.endsWith('.mjs')) staticFiles.set(`runtime/${name}`, path.join(runtimeDir, name));
    }
  }
  const outfits = new Map();
  if (config.wardrobeDir) for (const n of [1,2]) {
    outfits.set('runtime/coat-'+n+'.mjs', 'src/runtime/coat-'+n+'.mjs');
    outfits.set('assets/hat-'+n+'.png', 'renderer/assets/hat-'+n+'.png');
  }
  staticFiles.set('core.js', config.coreFile);
  staticFiles.set('pixi.js', path.resolve(path.dirname(require.resolve('pixi.js')), '../browser/pixi.min.js'));
  staticFiles.set('live2d.js', path.join(path.dirname(require.resolve('pixi-live2d-display')), 'cubism4.min.js'));
  let origin;
  const server = createServer(async (req, res) => {
    try {
      // The token grants access only to this model's reference allowlist, never arbitrary files.
      if (req.headers.host !== new URL(origin).host) { res.writeHead(403).end(); return; }
      const url = new URL(req.url, origin);
      if (req.method === 'POST' && url.pathname === '/bridge') {
        if (!bridgeToken || req.headers.authorization !== `Bearer ${bridgeToken}`) { res.writeHead(403).end(); return; }
        let size = 0; const parts = [];
        for await (const part of req) { size += part.length;         if (size > 2048) { res.writeHead(413).end(); return; } parts.push(part); }
        let input; try { input = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { res.writeHead(400).end(); return; }
        if (!input || !['idle', 'thinking', 'answering', 'error'].includes(input.mode)) { res.writeHead(400).end(); return; }
        const activityPacket=Object.hasOwn(input,'activeCount');
        if (activityPacket && typeof input.christmas === 'boolean') config.wardrobe?.pulse(input.christmas);
        if(config.nativeDSH){
          if(activityPacket){
            const prev=config.activity?.snapshot?.();
            if(input.mode==='error'){
              heldCount=Math.max(0,Math.min(99,Number(input.activeCount)||0));
              if(heldCount>0){
                clearRetry();
                if(!prev?.activeCount&&dialogueMode!=='answering')dialogueMode='thinking';
                resumed=true;
              }
              input.mode=activityMode('error',heldCount,dialogueMode,resumed);
              if(input.mode==='idle'&&['thinking','answering'].includes(dialogueMode)&&
                 ['thinking','answering'].includes(prev?.mode)){
                waitForFinish();
                input.mode=prev.mode;
              }
            }else{
              clearRetry();heldCount=null;resumed=false;
              if(input.mode==='idle')dialogueMode='idle';
            }
            if(input.mode==='thinking'&&(!prev?.connected||prev.mode==='idle'||prev.mode==='error'))
              config.onDialogue?.({mode:'thinking',mood:'curious'});
            // A cancelled or silent turn may have no final dialogue packet.
            // End attention independently of speech, without committing a reply.
            if(prev?.connected && ['thinking','answering'].includes(prev.mode) &&
               (input.mode==='error'||(input.mode==='idle'&&Number(input.activeCount)===0))){
              config.onDialogue?.({mode:input.mode,activityOnly:true});
            }
            nativeMode=input.mode;
            lastNativeActivity=Date.now();
            // The installed plugin emits 'normal' only during tool argument
            // streaming. Retain a visible processing gesture, but never defer
            // a reply, error, deep reasoning or an idle transition.
            if(input.mode!=='thinking'||input.thinkingPhase==='deep')toolUntil=0;
            else if(input.thinkingPhase==='normal')toolUntil=lastNativeActivity+3200;
            else if(lastNativeActivity<toolUntil)input.thinkingPhase='normal';
          }
          else if(!input.poll){
            dialogueMode=nativeMode=input.mode;
            if(heldCount!==null&&Date.now()-lastNativeActivity<=2200){
              const prev=config.activity?.snapshot?.();
              if(dialogueMode==='error')resumed=false;
              if(dialogueMode==='error'||dialogueMode==='idle')clearRetry();
              const mode=retryTimer?dialogueMode:activityMode('error',heldCount,dialogueMode,resumed);
              if(prev?.mode!==mode)config.activity?.ingest?.({mode,activeCount:heldCount});
            }
          }
          // An already running legacy pet may own the activity port. In that
          // case the dialogue channel still supplies a 1 s polling heartbeat.
          if(!activityPacket&&Date.now()-lastNativeActivity>2200){
            const mode=input.poll?nativeMode:input.mode;
            config.activity?.ingest?.({mode,activeCount:['thinking','answering'].includes(mode)?1:0});
          }
        }
        if(!input.poll&&(!config.multiplex||!activityPacket))config.onDialogue?.(input);
        if(!config.multiplex||activityPacket)
        config.activity?.ingest?.({ mode: input.mode, thinkingPhase: input.thinkingPhase, activeCount: input.activeCount, balance: input.balance });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ persona:activityPacket?undefined:config.persona?.(), refresh: (!config.multiplex||activityPacket)&&config.activity?.takeRefresh?.() === true }));
        return;
      }
      const lease = config.wardrobe?.lease;
      const coatBase = lease && config.wardrobeDir && `/${lease.token}/`;
      const festive = config.festiveBody === true || Boolean(coatBase && url.pathname.startsWith(coatBase));
      if (festive && (!lease || lease.controller.signal.aborted)) { res.writeHead(404).end(); return; }
      const base = festive && !config.festiveBody ? coatBase : `/${token}/`;
      if (!url.pathname.startsWith(base)) { res.writeHead(404).end(); return; }
      const key = decodeURIComponent(url.pathname.slice(base.length));
      if(req.method==='POST' && ['preferences.json','telemetry.json'].includes(key)) {
        if(req.headers.origin!==origin){res.writeHead(403).end();return;}
        let size=0;const parts=[];
        for await (const part of req){size+=part.length;if(size>2048){res.writeHead(413).end();return;}parts.push(part);}
        let input;try{input=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{res.writeHead(400).end();return;}
        if(key==='preferences.json') await preferences.update(input);
        else telemetry={mode:['idle','thinking','answering','error'].includes(input.mode)?input.mode:'idle',frames:Number(input.frames)||0,zoom:Number(input.zoom)||1,x:Number(input.x)||0,y:Number(input.y)||0,expression:String(input.expression||'').slice(0,40),motion:String(input.motion||'').slice(0,40),at:Date.now()};
        res.writeHead(204).end();return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'no-store');
      let bytes, type;
      const binding = festive && config.wardrobe?.ready && config.wardrobe.resource(key, config.festiveBody);
      if (binding) {
        res.setHeader('Content-Type', mime(key));
        res.end(req.method === 'HEAD' ? undefined : binding);
        return;
      }
      if(key==='events' && config.activity && req.method==='GET') {
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});
        streams.add(res);const send=s=>res.write(`data: ${JSON.stringify(s)}\n\n`);
        send(config.activity.snapshot());const unsubscribe=config.activity.subscribe(send);
        const heartbeat=setInterval(()=>res.write(': keepalive\n\n'),15000);
        res.on('close',()=>{clearInterval(heartbeat);unsubscribe();streams.delete(res);});return;
      } else if(key==='preferences.json') {
        bytes=JSON.stringify(preferences.get());type='application/json';
      } else if(key==='runtime.json') {
        bytes=JSON.stringify({activity:config.activity?.snapshot()||{mode:'idle'},history:config.activity?.history()||[],telemetry});type='application/json';
      } else if (key === 'status.json') {
        bytes = JSON.stringify({ ok: !failure, error: failure, ...(config.a12?{a12:true}:{}), ...(config.nativeA12?{nativeA12:true}:{}), ...state?.report }); type = 'application/json; charset=utf-8';
      } else if (festive && outfits.has(key)) {
        const rel = outfits.get(key);
        if (!config.wardrobe?.ready) { res.writeHead(404).end(); return; }
        const wardrobeDir = typeof config.wardrobeDir === 'function' ? config.wardrobeDir() : config.wardrobeDir;
        if (!wardrobeDir) { res.writeHead(404).end(); return; }
        bytes = await readFile(path.join(wardrobeDir, rel));
        if (config.wardrobe.lease !== lease || !validAsset(rel, bytes)) {
          res.writeHead(404).end(); return;
        }
        type = mime(key);
      } else if (portrait && key === 'portrait/model.model3.json') {
        bytes = JSON.stringify(portrait.model); type = mime(key);
      } else if (key === 'model/model.model3.json' && state) {
        bytes = JSON.stringify(state.model); type = 'application/json; charset=utf-8';
      } else if ((key.startsWith('model/generated/') || (portrait && key.startsWith('portrait/generated/'))) && state) {
        const motion = authoredMotion(key.split('/').at(-1));
        if (!motion) { res.writeHead(404).end(); return; }
        bytes = JSON.stringify(motion); type = 'application/json; charset=utf-8';
      } else {
        const file = key.startsWith('model/') ? state?.allowed.get(key.slice(6)) : key.startsWith('portrait/') ? portrait?.allowed.get(key.slice(9)) : staticFiles.get(key);
        if (!file) { res.writeHead(404).end(); return; }
        bytes = await readFile(file); type = mime(key);
        if (config.festiveBody && key.startsWith('model/')) {
          const rel = 'elder/sdk/' + key.slice(6);
          if (config.wardrobe.lease !== lease || !validAsset(rel, bytes)) {
            res.writeHead(404).end(); return;
          }
        }
        // Only replace verified atlas revisions on this paired RC3 rig.
        if (portrait && config.seatPreview && !config.festiveBody) {
          const patch=key==='portrait/大肥鱼.4096/texture_00.png'?['chin','a94e61d0f5a857b0c860b65d6c844b3f7dbb9e0dd53a72c21bc29a544ae48652']:
            key==='model/model.4096/texture_07.png'?['cast','c466fab9283ed9d38221e8bef59b1331df62833cf1ebeb81d9476f1eb6dc1b3c']:null;
          if(patch && createHash('sha256').update(bytes).digest('hex')===patch[1]){
            const local=path.join(path.dirname(config.modelFile),'jaw',patch[0]+'.png');
            try { bytes=await readFile(local); } catch(e) { if(e.code!=='ENOENT')throw e; }
          }
        }
      }
      res.setHeader('Content-Type', type);
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (e) { res.writeHead(e instanceof URIError ? 400 : 500).end('Local asset could not be loaded'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
  if (config.bridgeFile && bridgeToken) {
    await mkdir(path.dirname(config.bridgeFile), { recursive: true });
    const temporary = `${config.bridgeFile}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(temporary, JSON.stringify({ port: server.address().port, token: bridgeToken, pid: process.pid }), 'utf8');
    await rename(temporary, config.bridgeFile);
  }
  const unsubscribeLink=config.multiplex && config.activity?.subscribe?.(state=>{
    if(state.event==='disconnect'){clearRetry();heldCount=null;resumed=false;lastNativeActivity=toolUntil=0;dialogueMode=nativeMode='idle';config.onDialogue?.({mode:'idle',disconnected:true})}
  });
  const viewerURL = token => `${origin}/${token}/index.html${portrait ? '#fusion' : ''}`;
  return { url: viewerURL(token), coatURL: () => {
    const lease = config.wardrobe?.lease;
    return config.wardrobeDir && lease ? viewerURL(lease.token) : undefined;
  }, report: state?.report, error: failure, close: async () => {clearRetry();if(unsubscribeLink)unsubscribeLink();for(const res of streams)res.end();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});await preferences.flush();if(config.bridgeFile)await rm(config.bridgeFile,{force:true});if(ownsActivity)config.activity.dispose();} };
}
